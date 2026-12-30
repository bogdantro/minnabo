import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import nb from '@/i18n/nb';
import type { CommunityProject, ProjectKind } from '@/domain/community';
import { useDeleteProject, useProjectSupport, useProjects, useSaveProject, useSupportProject } from '@/api/communityQueries';
import { useProfile } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLocationScope } from '@/lib/locationScope';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { haptics } from '@/lib/haptics';
import { confirm } from '@/lib/confirm';
import { sharePdf } from '@/lib/pdf';
import { proposalPdfHtml } from '@/lib/proposalPdf';
import { HEADING_2 } from '@/lib/a11yLevel';
import { HomeTabBar } from '@/components/HomeTabBar';
import { colors, fonts, radius, screenPadding, shadow, text } from '@/theme/theme';
import { Button, Checkbox, EmptyState, Field, Icon, IconButton, Input, Note, Pill, Screen, Sheet, SubHeader, Tabs, TextLink } from '@/components/ui';

type Tab = 'on' | 'mine' | 'end';
/** «Publiser» needs a title of five letters and a description of ten (change log §1: was 20). */
const TITLE_MIN = 5;
const BODY_MIN = 10;

/**
 * «Prosjekter» (Ny-Prosjekter): Pågår / Mine / Avsluttet, one card per project with its steps and support, a detail
 * sheet (steps, PDF and «Marker som sendt» for my forslag), and «Start et prosjekt».
 */
export function ProjectsScreen() {
  const router = useRouter();
  const me = useCurrentUser();
  const { municipality } = useLocationScope();
  const kommune = me.municipality || municipality || '';
  const x = nb.xFelles2.projects;
  // ?vis=<id> (from «Søk i Fellesskap»): that prosjekt comes first and opens
  const { vis } = useLocalSearchParams<{ vis?: string }>();
  const all = useProjects(kommune).data ?? [];
  const focus = typeof vis === 'string' ? all.find((p) => p.id === vis) : undefined;
  const ordered = focus ? [focus, ...all.filter((p) => p.id !== focus.id)] : all;
  const [tab, setTab] = useState<Tab>('on');
  const [openId, setOpenId] = useState<string | null>(typeof vis === 'string' ? vis : null);
  const [creating, setCreating] = useState(false);
  const shown = ordered.filter((p) => (tab === 'mine' ? p.authorId === me.id : tab === 'end' ? !!p.closedAt : !p.closedAt));
  const open = all.find((p) => p.id === openId);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/fellesskap'));
  const empty = { on: [x.emptyOn, x.emptyOnSub], mine: [x.emptyMine, x.emptyMineSub], end: [x.emptyEnd, x.emptyEndSub] }[tab];

  return (
    <Screen
      scroll
      white
      spacer="nav"
      header={
        <SubHeader title={x.title} onBack={back} right={<IconButton icon="plus" variant="flat" accessibilityLabel={x.newA11y} onPress={() => setCreating(true)} testID="projects-new" />} />
      }
      footer={me.isYouth ? undefined : <HomeTabBar active="fellesskap" />}
      testID="projects"
    >
      <Text style={[text.meta, styles.lead]}>{x.lead}</Text>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'on', label: x.tabs.on },
          { value: 'mine', label: x.tabs.mine },
          { value: 'end', label: x.tabs.end },
        ]}
      />
      {shown.map((p) => (
        <ProjectCard key={p.id} project={p} mine={p.authorId === me.id} onOpen={() => setOpenId(p.id)} />
      ))}
      {shown.length === 0 ? (
        <EmptyState icon="sparkle" title={empty[0]} body={empty[1]} actionLabel={tab === 'end' ? undefined : nb.felles.projects.new} onAction={tab === 'end' ? undefined : () => setCreating(true)} />
      ) : null}

      <ProjectSheet project={open} mine={open?.authorId === me.id} kommune={kommune} onClose={() => setOpenId(null)} />
      <NewProjectSheet
        visible={creating}
        onClose={() => setCreating(false)}
        kommune={kommune}
        onDone={() => {
          setCreating(false);
          setTab('mine');
        }}
      />
    </Screen>
  );
}

/** `.pj`: kind, title, who, step bars, supporters and the support button (or «Ferdig» / «Ditt»). */
function ProjectCard({ project: p, mine, onOpen }: { project: CommunityProject; mine: boolean; onOpen: () => void }) {
  const x = nb.xFelles2.projects;
  const author = useProfile(p.authorId).data;
  const support = useProjectSupport(p.id).data;
  const toggle = useSupportProject(p.id);
  const ended = !!p.closedAt;
  const proposal = p.kind === 'PROPOSAL';
  const count = support?.count ?? 0;
  const by = x.by(author?.displayName.split(' ')[0] ?? '', author?.location.place ?? '');

  const back = () => {
    const on = !support?.mine;
    toggle.mutate(
      { on },
      {
        onSuccess: () => {
          haptics.success();
          if (on) toast.success(x.supportedToast, { icon: 'check' });
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );
  };

  return (
    <View style={styles.card} testID={`project-${p.id}`}>
      <View style={styles.top}>
        <Pill label={nb.felles.projects.kinds[p.kind]} tone={proposal ? 'blue' : 'lime'} size="sm" />
        {p.sentAt ? <Pill label={nb.felles.projects.sent} tone="green" size="sm" /> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${p.title}, ${by}`} onPress={onOpen} testID={`project-open-${p.id}`}>
        <Text style={styles.title} {...HEADING_2}>
          {p.title}
        </Text>
        {by ? <Text style={styles.by}>{by}</Text> : null}
      </Pressable>
      {p.steps.length ? (
        <View style={styles.bars} accessible accessibilityLabel={x.steps(p.stepsDone, p.steps.length)}>
          {p.steps.map((s, i) => (
            <View key={`${i}-${s}`} style={[styles.barSeg, i < p.stepsDone && styles.barOn]} />
          ))}
        </View>
      ) : null}
      <View style={styles.ft}>
        <Text style={[styles.count, styles.flex]}>{nb.felles.projects.supporters(count)}</Text>
        {mine ? (
          <Pill label={x.mine} tone="ink" size="sm" testID={`project-mine-${p.id}`} />
        ) : ended ? (
          <Pill label={x.done} tone="sand" icon="check" size="sm" testID={`project-done-${p.id}`} />
        ) : (
          <Button
            label={support?.mine ? x.supporting : x.support}
            variant={support?.mine ? 'white' : 'ink'}
            size="sm"
            block={false}
            loading={toggle.isPending}
            onPress={back}
            testID={`project-support-${p.id}`}
          />
        )}
      </View>
    </View>
  );
}

/** The detail sheet: body, steps (mine tick them off), PDF / «Marker som sendt» for my forslag, and support. */
function ProjectSheet({ project: p, mine, kommune, onClose }: { project?: CommunityProject; mine: boolean; kommune: string; onClose: () => void }) {
  const x = nb.xFelles2.projects;
  const support = useProjectSupport(p?.id ?? '').data;
  const toggle = useSupportProject(p?.id ?? '');
  const save = useSaveProject(kommune);
  const remove = useDeleteProject(kommune);
  const [showName, setShowName] = useState(false);
  if (!p) return null;
  const ended = !!p.closedAt;
  const proposal = p.kind === 'PROPOSAL';
  const count = support?.count ?? 0;
  const base = { id: p.id, kind: p.kind, title: p.title, body: p.body, steps: p.steps, municipality: p.municipality };
  const fail = (e: unknown) => toast.error(serverMessage(e, nb.toast.genericError));

  const step = (done: number) => save.mutate({ ...base, stepsDone: done }, { onError: fail });
  const back = () => {
    const on = !support?.mine;
    toggle.mutate(
      { on, showName },
      {
        onSuccess: () => {
          haptics.success();
          if (on) toast.success(x.supportedToast, { icon: 'check' });
        },
        onError: fail,
      },
    );
  };
  const shareMine = async () => {
    try {
      await Clipboard.setStringAsync(Linking.createURL('/prosjekter', { queryParams: { vis: p.id } }));
      toast.success(x.copied, { icon: 'check' });
    } catch {
      toast.error(nb.toast.genericError);
    }
  };

  const footer = ended ? (
    <Note icon="check">{x.doneNote(count)}</Note>
  ) : mine ? (
    <Button label={x.shareMine(count)} variant="white" block onPress={() => void shareMine()} testID="project-share" />
  ) : (
    <Button label={support?.mine ? x.supportingLong : x.supportLong} variant={support?.mine ? 'white' : 'ink'} block loading={toggle.isPending} onPress={back} testID="project-sheet-support" />
  );

  return (
    <Sheet visible onClose={onClose} title={p.title} scroll heightRatio={0.89} footer={footer} testID="project-sheet">
      <View style={styles.sheetPill}>
        <Pill label={nb.felles.projects.kinds[p.kind]} tone={proposal ? 'blue' : 'lime'} size="sm" />
      </View>
      {p.body ? <Text style={styles.body}>{p.body}</Text> : null}
      {p.steps.length ? (
        <>
          <Text style={[text.groupHead, styles.stepsHead]}>{x.stepsHead.toUpperCase()}</Text>
          {p.steps.map((s, i) => {
            const done = i < p.stepsDone;
            return (
              // `.pj-step`; the owner ticks a step off (or back)
              <Pressable
                key={`${i}-${s}`}
                disabled={!mine || ended}
                accessibilityRole={mine ? 'checkbox' : 'text'}
                accessibilityState={mine ? { checked: done } : undefined}
                accessibilityLabel={s}
                onPress={() => step(done ? i : i + 1)}
                style={styles.step}
              >
                <View style={[styles.stepDot, done && styles.stepDotOn]}>{done ? <Icon name="check" size={13} color={colors.white} strokeWidth={3} /> : null}</View>
                <Text style={styles.stepText}>{s}</Text>
              </Pressable>
            );
          })}
        </>
      ) : null}

      {proposal && !ended && !mine && !support?.mine ? (
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: showName }} onPress={() => setShowName((v) => !v)} style={styles.nameRow}>
          <Checkbox checked={showName} />
          <Text style={[text.meta, styles.flex]}>{nb.felles.projects.showName}</Text>
        </Pressable>
      ) : null}

      {mine ? (
        <View style={styles.ownerBtns}>
          {proposal ? (
            <Button
              label={x.pdf}
              icon="download"
              variant="soft"
              block
              onPress={() => void sharePdf(proposalPdfHtml(p, count, support?.names ?? []), nb.felles.projects.pdfTitle(p.title))}
              testID="project-pdf"
            />
          ) : null}
          {proposal && !p.sentAt ? (
            <Button
              label={nb.felles.projects.markSent}
              variant="white"
              block
              onPress={() =>
                save.mutate(
                  { ...base, stepsDone: p.steps.length, sent: true },
                  {
                    onSuccess: () => {
                      toast.success(x.sentToast, { icon: 'check' });
                      onClose();
                    },
                    onError: fail,
                  },
                )
              }
              testID="project-mark-sent"
            />
          ) : null}
          <View style={styles.ownerLinks}>
            {!ended ? <TextLink label={nb.felles.projects.close} icon="check" onPress={() => save.mutate({ ...base, closed: true }, { onError: fail })} /> : null}
            <TextLink
              label={nb.felles.projects.remove}
              icon="trash"
              onPress={async () => {
                if (await confirm({ title: nb.felles.projects.removeConfirm, confirmLabel: nb.felles.projects.remove, destructive: true })) {
                  remove.mutate(p.id, { onSuccess: onClose, onError: fail });
                }
              }}
            />
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}

function NewProjectSheet({ visible, onClose, kommune, onDone }: { visible: boolean; onClose: () => void; kommune: string; onDone: () => void }) {
  const x = nb.xFelles2.projects;
  const save = useSaveProject(kommune);
  const [kind, setKind] = useState<ProjectKind>('PROJECT');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tried, setTried] = useState(false);
  const bad = title.trim().length < TITLE_MIN || body.trim().length < BODY_MIN;
  const submit = () => {
    if (bad) {
      setTried(true);
      return;
    }
    save.mutate(
      { kind, title, body, steps: [...x.defaultSteps[kind]], municipality: kommune },
      {
        onSuccess: () => {
          haptics.success();
          toast.success(nb.felles.projects.saved, { icon: 'check' });
          setTitle('');
          setBody('');
          setTried(false);
          onDone();
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );
  };
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={nb.felles.projects.new}
      scroll
      heightRatio={0.89}
      footer={<Button label={nb.felles.projects.save} block loading={save.isPending} onPress={submit} testID="project-publish" />}
    >
      <View style={styles.kinds} accessibilityRole="radiogroup">
        {(['PROJECT', 'PROPOSAL'] as ProjectKind[]).map((k) => (
          // `.pj-type`: the chosen one has a 2 pt ink ring on warm
          <Pressable
            key={k}
            accessibilityRole="radio"
            accessibilityState={{ checked: kind === k }}
            accessibilityLabel={nb.felles.projects.kinds[k]}
            onPress={() => setKind(k)}
            style={[styles.kind, kind === k ? styles.kindOn : styles.kindOff]}
          >
            <View style={styles.kindIc}>
              <Icon name={k === 'PROJECT' ? 'users' : 'file'} size={20} color={colors.ink} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.kindTitle}>{nb.felles.projects.kinds[k]}</Text>
              <Text style={styles.kindSub}>{x.kindSub[k]}</Text>
            </View>
          </Pressable>
        ))}
      </View>
      <Field label={x.titleLabel} style={styles.mt18}>
        <Input value={title} onChangeText={setTitle} maxLength={90} placeholder={nb.felles.projects.titlePh} accessibilityLabel={x.titleLabel} testID="project-title" />
      </Field>
      <Field label={x.bodyLabel} style={styles.mt14}>
        <Input value={body} onChangeText={setBody} maxLength={1500} multiline placeholder={x.bodyPh} accessibilityLabel={x.bodyLabel} testID="project-body" />
      </Field>
      {tried && bad ? (
        <View style={styles.err} accessibilityRole="alert">
          <Icon name="alert" size={16} color={colors.danger} />
          <Text style={styles.errText}>{x.error}</Text>
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  mt14: { marginTop: 14 },
  mt18: { marginTop: 18 },
  lead: { marginHorizontal: screenPadding, marginBottom: 12 },
  // `.pj`
  card: { marginTop: 14, marginHorizontal: screenPadding, padding: 16, borderRadius: radius.card, ...shadow.ringIb },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 22, color: colors.ink, marginTop: 10, marginBottom: 2 },
  by: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute },
  bars: { flexDirection: 'row', gap: 4, marginTop: 12 },
  barSeg: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.line },
  barOn: { backgroundColor: colors.limeDeep },
  ft: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  count: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 16, color: colors.ink2 },
  sheetPill: { flexDirection: 'row' },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22.5, color: colors.ink, marginTop: 12 },
  stepsHead: { marginTop: 20, marginBottom: 2 },
  // `.pj-step`
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, minHeight: 46, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  stepDot: { width: 26, height: 26, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.ringInput, alignItems: 'center', justifyContent: 'center' },
  stepDotOn: { backgroundColor: colors.ok, borderColor: colors.ok },
  stepText: { flex: 1, minWidth: 0, fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 19.5, color: colors.ink },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, marginTop: 12 },
  ownerBtns: { gap: 8, marginTop: 18 },
  ownerLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingTop: 6 },
  // `.pj-type`
  kinds: { gap: 10 },
  kind: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: radius.thumb, backgroundColor: colors.white },
  kindOff: { ...shadow.ringIb },
  kindOn: { borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.warm, padding: 12 },
  kindIc: { width: 40, height: 40, borderRadius: radius.tile, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  kindTitle: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 18.6, color: colors.ink },
  kindSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute, marginTop: 2 },
  err: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  errText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 18, color: colors.danger },
});
