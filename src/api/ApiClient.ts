import type { CategoryRow } from '@/domain/categories';
import type { OppdragApi } from './oppdragApi';
import type { NoticeTopic } from '@/domain/community';
import type {
  CategoryJobs,
  EventMessage,
  EventType,
  EventRsvps,
  GuardianYouth,
  ReviewAwaitingCheck,
  Household,
  LendCategory,
  LendItem,
  LendRequest,
  LendBusy,
  NoticePoll,
  NoticeQueue,
  NoticeReaction,
  NoticeReactionEmoji,
  NoticeReservation,
  PhotoDraft,
  RsvpStatus,
  LinkPreview,
  AgendaItem,
  AgreementSnapshot,
  AgreementTimeProposal,
  HelperStatus,
  NoShowReason,
  NoShowReport,
  GuardianLinks,
  PriceRange,
  PostReach,
  AppNotification,
  JobWorkspace,
  PortfolioItem,
  ReliabilityDetails,
  JobParty,
  JobPhotoPhase,
  MaterialPayer,
  CompletionConfirmation,
  Conversation,
  Listing,
  ListingFilter,
  ListingSort,
  ListingStatus,
  ListingType,
  Message,
  Proposal,
  PublicProfile,
  Report,
  ReportTargetType,
  NoticeboardPost,
  NoticeComment,
  Partner,
  Donation,
  NoticeKind,
  SaleDetails,
  Review,
  SkillEndorsement,
  VerificationKind,
  AgreedSum,
  ListingQuestion,
  PoliceCertificate,
  ThankCard,
  ThankCardKind,
  YearRecap,
} from '@/domain/types';
import type { Actor, ProposalEvent } from '@/domain/proposalMachine';

export type SavedSearchRecord = {
  id: string;
  name: string;
  filter: ListingFilter;
  sort: ListingSort;
  createdAt: string;
  /** the bell: notify me about new matches */
  alert?: boolean;
  /** ISO – last time "Kjør søk" was pressed */
  lastRunAt?: string;
};

/** Varslinger: one switch per notification type and channel. */
export type NotifKey = 'msg' | 'offer' | 'changed' | 'decided' | 'time' | 'done' | 'review' | 'match' | 'board' | 'mod';
export type NotificationPrefs = {
  /** "Alle varsler" – off pauses everything except safety/moderation */
  master: boolean;
  /** Innstillinger quick switches: channel on/off */
  channels: { push: boolean; email: boolean };
  push: Record<NotifKey, boolean>;
  email: Record<NotifKey, boolean>;
  quiet: { on: boolean; from: string; to: string };
  /** «Én oppsummering om dagen» (0110): one push a day instead of one per new oppdrag */
  matchDaily?: boolean;
  /** MinNabo › ⋯ › «Demp nyheter og tips» (0160): false = no varsel for MinNabo's news and polls; account messages still come */
  minnaboNews?: boolean;
};

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  master: true,
  channels: { push: true, email: false },
  // «Nye oppdrag» (match) and «Oppslag i nabolaget» (board) on: that's what brings people back
  push: { msg: true, offer: true, changed: true, decided: true, time: true, done: true, review: true, match: true, board: true, mod: true },
  email: { msg: false, offer: true, changed: false, decided: true, time: true, done: false, review: false, match: false, board: false, mod: true },
  // off until the person turns it on; the hours are ready for when they do
  quiet: { on: false, from: '22:00', to: '07:00' },
};

/** Private settings (profile_settings) – only the owner can read them. */
export type MySettings = { email?: string; notificationPrefs: NotificationPrefs };

/** Merge stored (possibly partial / older) prefs over the defaults. */
export function withDefaultPrefs(p: Partial<NotificationPrefs> | null | undefined): NotificationPrefs {
  const d = DEFAULT_NOTIFICATION_PREFS;
  return {
    master: p?.master ?? d.master,
    channels: { ...d.channels, ...(p?.channels ?? {}) },
    push: { ...d.push, ...(p?.push ?? {}) },
    email: { ...d.email, ...(p?.email ?? {}) },
    quiet: { ...d.quiet, ...(p?.quiet ?? {}) },
    matchDaily: p?.matchDaily ?? false,
    minnaboNews: p?.minnaboNews ?? true,
  };
}

/** Extra oppdrag settings from the Legg ut wizard (stored next to the listing). */
export type ListingExtras = {
  offerAudience: 'ALL' | 'VERIFIED';
  maxDistanceKm?: number;
  /** "ditt anslag (vises ikke)" – only the owner can read it back */
  privateEstimateMinor?: number | null;
  estimatedMinutes?: number;
  /** the wizard form as entered, so "Rediger" reopens it exactly */
  wizard?: unknown;
  /** ISO – «Det haster» deadline; null = not urgent (rules in 0071_urgent_oppdrag.sql) */
  urgentUntil?: string | null;
  /** ISO – «Send til faste hjelpere først»: new oppdrag only, the server caps it at two hours (0086) */
  firstToFollowedUntil?: string | null;
  /** «Del hjelperen med naboene» (0108): snømåking and hage only */
  sharedStreet?: boolean;
  /** posted in senior mode («Hjelp for eldre», 0110) */
  fromSenior?: boolean;
};

/** What «Hjelperen kom ikke» did: urgent = it is a hasteoppdrag now, others = tilbud asked again. */
export type RescueResult = { urgent: boolean; others: number; reportId?: string };

/** A finished job the person must review before posting or giving tilbud again (0072). */
export type PendingReview = {
  proposalId: string;
  listingId: string;
  listingTitle: string;
  otherId: string;
  otherName: string;
  completedAt: string;
};

/** What edit mode needs that isn't on the public listing. */
export type ListingEditData = { wizard: unknown | null; privateEstimateMinor: number | null };

/** Fields the sender can change on an open tilbud. */
export type EditProposalPatch = {
  priceAmountMinor: number;
  /** «Omtrentlig pris» / «Fast pris» (0130); left out = unchanged */
  priceKind?: 'APPROX' | 'FIXED';
  scheduledText?: string;
  /** ISO, or null when the offer has no fixed day */
  scheduledAt?: string | null;
  durationText?: string;
  message?: string;
  caveats?: string;
};

export type AccountStatus = { suspended: boolean; deleted: boolean };

/** A suspended account's open case (0120): when it started, and the token that lets the signed-out person write to us. */
export type SuspensionCase = { since: string; appealToken: string };

/** What Vipps confirmed about the signed-in person (profile_private, owner-only). */
export type MyAccount = {
  /** logged in with Vipps (false for development logins) */
  vipps: boolean;
  /** under 18 → youth account; enforced on the backend */
  youth: boolean;
  age?: number;
  birthYear?: number;
  fullName?: string;
  /** "+47 ••• •• 234" */
  phoneMasked?: string;
  emailMasked?: string;
};

/**
 * Platform settings the website's admin controls (public.app_settings, readable before login too).
 * Other keys in that table are website-only and ignored here.
 */
export type AppSettings = {
  /** platform.maintenance_mode – the whole app shows "Vi oppdaterer MinNabo" */
  maintenance: boolean;
  /** platform.registration_open – false: new Vipps sign-ups are turned away, existing users log in */
  registrationOpen: boolean;
  /** platform.default_radius_km – starting value for "Maks avstand til hjelperen" in Legg ut */
  defaultRadiusKm?: number;
  /** partners.version – changes on every partner change on the website */
  partnersVersion: string;
  /** partners.max_hovedpartnere */
  maxHovedpartnere: number;
  /** platform.min_app_version – older builds show «Oppdater appen»; 0.0.0 stops nobody */
  minAppVersion: string;
  /** platform.transcripts_enabled – «Vis som tekst» on talemeldinger (needs a speech service) */
  transcriptsEnabled: boolean;
  /** platform.ai_enabled – «Skriv fra et bilde» and «Vis på norsk» (Claude; needs ANTHROPIC_API_KEY) */
  aiEnabled: boolean;
};

/** partner id → how many neighbours have thanked, and whether I am one of them */
export type PartnerThanks = Record<string, { count: number; mine: boolean }>;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  maintenance: false,
  registrationOpen: true,
  partnersVersion: '',
  maxHovedpartnere: 4,
  minAppVersion: '0.0.0',
  transcriptsEnabled: false,
  aiEnabled: false,
};

/** Phone and home notes of someone you have an accepted tilbud with (shared_contact, 0057). */
export type SharedContact = { phone?: string; homeNotes?: string };

/** Bedrift registration (business_profiles). */
export type BusinessProfile = {
  profileId: string;
  orgNr: string;
  companyName: string;
  contactPerson: string;
  email: string;
  phone: string;
  categorySlugs: string[];
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  /** why MinNabo said no (shown with "Avvist") */
  rejectionReason?: string;
  /** when the admin approved or rejected it («avvist 21. des») */
  decidedAt?: string | null;
};

export type ConsentRecord = {
  id: string;
  terms: boolean;
  privacy: boolean;
  age: boolean;
  /** optional "tips om oppdrag" (0024); undefined on rows from before it existed */
  tips?: boolean;
  createdAt: string;
};

/** One message in my thread with «MinNabo» (0066): from the admin, or my own answer. */
export type MinNaboMessage = {
  id: string;
  fromAdmin: boolean;
  body: string;
  createdAt: string;
  /** when I read it (admin messages only) */
  readAt?: string;
  /** set when the message went to many people */
  broadcastId?: string;
  kind: 'MESSAGE' | 'NEWS' | 'POLL';
  title?: string;
  pollOptions?: string[];
  pollClosed?: boolean;
  /** 1-based */
  myVote?: number;
  /** votes per option; only after I have voted or the poll has closed */
  pollCounts?: number[];
  /** buttons and cards MinNabo attached (0111); names are filled in by the server */
  attachments?: MinNaboAttachment[];
};

/** A button to a place in the app, or a business / nabolag / lag card (0111). See domain/minnaboLinks. */
export type MinNaboAttachment =
  | { type: 'route'; key: string; label?: string }
  | { type: 'partner' | 'nabolag' | 'lag'; id: string; label?: string; name?: string; sub?: string; logo?: string; place?: string };

/** One nabolag on the list MinNabo manages (0065). A person can be in at most 3. */
export type NabolagSummary = {
  id: string;
  name: string;
  place: string;
  municipality: string;
  memberCount: number;
  isMember: boolean;
};

/** Nabolag: the group for one area (sted) in a kommune. `id` is null when the area is not a nabolag. */
export type NeighbourhoodInfo = {
  id: string | null;
  name: string;
  place: string;
  municipality: string;
  createdAt?: string;
  memberCount: number;
  isMember: boolean;
  /** latest members first, max 5 */
  memberIds: string[];
};

export type SubmitReportInput = {
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  details?: string;
  /** storage path in the private `report-attachments` bucket */
  attachmentPath?: string;
};

/** «1 av 2 hjelpere»: numbers only, never who (0086). */
export type HelperSlots = { needed: number; taken: number };

export type ListListingsParams = {
  filter?: ListingFilter;
  sort?: ListingSort;
};

export type ListConversationsParams = {
  unreadOnly?: boolean;
  query?: string;
};

export type ReviseProposalPatch = {
  priceAmountMinor?: number;
  scheduledText?: string;
  message?: string;
  caveats?: string;
};

export type SendProposalInput = {
  conversationId: string;
  listingId: string;
  priceAmountMinor: number;
  /** «Omtrentlig pris» (default) / «Fast pris» (0130) */
  priceKind?: 'APPROX' | 'FIXED';
  message?: string;
  scheduledText?: string;
  /** ISO, or null when the offer has no fixed day */
  scheduledAt?: string | null;
  durationText?: string;
  caveats?: string;
};

export type UpdateProfilePatch = {
  displayName?: string;
  presentation?: string;
  place?: string;
  municipality?: string;
  /** null removes the photo */
  avatarPath?: string | null;
  maxDistanceKm?: number;
  paused?: boolean;
  /** Feriemodus ends then (0125); null = until switched off. Ignored when `paused` is false. */
  pausedUntil?: string | null;
  availableForJobs?: boolean;
  /** the categories I want jobs in (Oppdrag for meg, match notifications) */
  categorySlugs?: string[];
  languages?: string[];
  hasCar?: boolean;
  availabilityText?: string;
  homeNotes?: string;
  portfolio?: string[];
  /** «Når er du vanligvis ledig?» – 0 = søndag … 6 = lørdag; [] clears it */
  availableWeekdays?: number[];
  /** Personvern: show me in «Mest hjelpsomme denne måneden» on Nabolag */
  highlightOptIn?: boolean;
  /** Personvern: «Vis meg på Nabolag» (0180) */
  showOnNabolag?: boolean;
};

/** «Mest hjelpsomme denne måneden»: a helper who opted in and how many jobs they finished this month. */
export type NeighbourhoodHighlight = { profileId: string; jobs: number };

/** Public offer count on an oppdrag – a number only, never who. */
export type OfferCount = { count: number; mine: boolean };

export type SubmitReviewInput = {
  agreementProposalId: string;
  listingId: string;
  fromProfileId: string;
  toProfileId: string;
  rating: number;
  comment?: string;
  tags?: string[];
  /** "Vil du anbefale …?" – true / false, undefined when not answered */
  recommends?: boolean;
  /** photos of the finished job, storage paths in `listing-images` (0099) */
  imagePaths?: string[];
};

export type RespondToProposalResult = {
  proposal: Proposal;
  agreement?: AgreementSnapshot;
};

/**
 * The data contract every screen depends on. `MockApiClient` (Jest) and
 * `SupabaseApiClient` (runtime) both implement it. Adding a method here means
 * adding it to both implementations.
 */
export type LendItemInput = {
  id?: string;
  title: string;
  category: LendCategory;
  note?: string;
  imagePath?: string | null;
  active?: boolean;
  neighbourhoodId?: string | null;
};

export interface ApiClient extends OppdragApi {
  // listings
  listListings(params?: ListListingsParams): Promise<Listing[]>;
  getListing(id: string): Promise<Listing>;
  createListing(listing: Listing, extras?: ListingExtras): Promise<Listing>;
  /** Owner edits an oppdrag (until a tilbud is accepted). Open offers get a notification. */
  updateListing(listingId: string, listing: Listing, extras: ListingExtras): Promise<Listing>;
  getListingEditData(listingId: string): Promise<ListingEditData>;
  /** Owner edits a «Tilbyr hjelp» post (0076): text, price, place, days, photos. */
  updateOffer(listingId: string, listing: Listing): Promise<Listing>;
  /** Signed-in user's account state – suspended accounts are signed out. */
  getAppSettings(): Promise<AppSettings>;
  /** public.categories: order, on/off, labels and tile colours set on the website. */
  listCategories(): Promise<CategoryRow[]>;
  /** Sign-out everywhere: every phone with this account has to log in with Vipps again. */
  signOutEverywhere(): Promise<void>;
  /** "N naboer har takket" per visible partner, and whether I have (partner_thanks_summary). */
  getPartnerThanks(): Promise<PartnerThanks>;
  /** "Takk for støtten": once per person per partner. Returns the new count. */
  thankPartner(partnerId: string): Promise<number>;
  /** Partner statistics for the website: an 'impression' or a 'click' (log_partner_event). */
  logPartnerEvent(partnerId: string, kind: 'impression' | 'click', kommune?: string): Promise<void>;
  getMyAccountStatus(): Promise<AccountStatus>;
  /** The open case while the account is suspended (null otherwise). Call before signing out: it needs the session. */
  getMySuspension(): Promise<SuspensionCase | null>;
  /** «Tror du det er feil?» on Suspendert – works signed out, with the case's token. */
  sendSuspensionAppeal(token: string, message: string): Promise<void>;
  getMyAccount(): Promise<MyAccount>;
  /** Tilbud I have sent (youth app "Mine tilbud"), newest first. */
  listSentProposals(): Promise<Proposal[]>;
  listMyListings(type?: ListingType): Promise<Listing[]>;
  /** Mine oppføringer: pause / activate / archive, and soft delete (REMOVED keeps chats and offers). Owner only. */
  setListingStatus(listingId: string, status: ListingStatus): Promise<void>;
  /** Notify nearby helpers whose offers match this task; returns how many. */
  notifyMatchingHelpers(listingId: string): Promise<number>;
  getListingOfferCount(listingId: string): Promise<OfferCount>;
  getHelperSlots(listingId: string): Promise<HelperSlots>;
  /** «Jeg trenger ikke flere»: the owner settles for the helpers already agreed. */
  closeHelperSlots(listingId: string): Promise<void>;
  /** «Spørsmål fra naboer» (0088), oldest first. */
  listListingQuestions(listingId: string): Promise<ListingQuestion[]>;
  askListingQuestion(listingId: string, body: string): Promise<ListingQuestion>;
  answerListingQuestion(id: string, answer: string): Promise<ListingQuestion>;
  deleteListingQuestion(id: string): Promise<void>;

  // conversations & messages
  listConversations(params?: ListConversationsParams): Promise<Conversation[]>;
  getConversation(id: string): Promise<Conversation>;
  startConversationForListing(listingId: string): Promise<Conversation>;
  /** Chat "Slå av varsler" – no push for this conversation. */
  setConversationMuted(conversationId: string, muted: boolean): Promise<void>;
  /** Innboks "Merk alle som lest". */
  markConversationsRead(conversationIds: string[]): Promise<void>;
  listMessages(conversationId: string): Promise<Message[]>;
  /** `replyToId`: the message this one answers. */
  sendMessage(conversationId: string, text: string, replyToId?: string): Promise<Message>;
  /** Your own message, for 10 minutes (0089). */
  deleteMessage(messageId: string): Promise<void>;
  /** Per person; a new message brings the conversation back to Innboks. */
  setConversationArchived(conversationId: string, archived: boolean): Promise<void>;
  /** The title and picture of a page linked in the chat (edge function `link-preview`), or null. */
  linkPreview(url: string): Promise<LinkPreview | null>;
  /** Writes a voice message out as text (edge function `transcribe`). */
  transcribeMessage(messageId: string): Promise<string>;
  /** `attachmentPath`: the photo's path in the private chat-attachments bucket. */
  sendAttachment(conversationId: string, attachmentPath: string): Promise<Message>;
  /** A talemelding: `attachmentPath` is the sound file in chat-attachments, `durationMs` its length (max 2 min). */
  sendVoice(conversationId: string, attachmentPath: string, durationMs: number): Promise<Message>;
  toggleReaction(conversationId: string, messageId: string, emoji: string): Promise<Message[]>;
  setPinnedMessage(conversationId: string, messageId: string | null): Promise<Message[]>;

  // proposals & agreements
  getProposal(id: string): Promise<Proposal>;
  listReceivedProposals(): Promise<Proposal[]>;
  listProposalsForListing(listingId: string): Promise<Proposal[]>;
  sendProposal(input: SendProposalInput): Promise<Proposal>;
  reviseProposal(proposalId: string, patch: ReviseProposalPatch): Promise<Proposal>;
  /** Sender edits an open tilbud (SENT / REVISION_PENDING); the recipient is notified. */
  editProposal(proposalId: string, patch: EditProposalPatch): Promise<Proposal>;
  /** The recipient opened the tilbud ("Sett av …"). No-op for everyone else. */
  markProposalSeen(proposalId: string): Promise<void>;
  respondToProposal(
    proposalId: string,
    event: ProposalEvent,
    actor: Actor,
  ): Promise<RespondToProposalResult>;
  getAgreement(proposalId: string): Promise<AgreementSnapshot | null>;
  /** Either party calls off an accepted agreement (ACCEPTED → CANCELLED). */
  cancelAgreement(proposalId: string, reason?: string): Promise<Proposal>;
  /**
   * «Hjelperen kom ikke» (owner, from the job morning): files the report, cancels the avtale,
   * opens the oppdrag again, optionally makes it urgent for today, asks the other tilbud (0074).
   */
  reportHelperNoShow(proposalId: string, reason: Exclude<NoShowReason, 'HELPER_CANCELLED'>, makeUrgent: boolean): Promise<RescueResult>;
  /**
   * «Gjør det til hasteoppdrag» on Mottatte tilbud: my open oppdrag goes on top for the rest of today.
   * A plain update of `urgent_until`; the 0071 trigger keeps the rules (oppdrag only, one at a time).
   */
  makeListingUrgent(listingId: string): Promise<void>;
  reportHelperNoShow(proposalId: string, reason: NoShowReason, makeUrgent: boolean): Promise<RescueResult>;
  /** Make the reopened oppdrag a hasteoppdrag for today, after the avtale was cancelled. */
  makeRescueUrgent(proposalId: string): Promise<void>;
  /** «Ja, jeg kan i dag» – the sender of another tilbud says it still stands. */
  confirmStillAvailable(proposalId: string): Promise<void>;
  /** «Bekreft at du kommer» (helper). */
  confirmAttendance(proposalId: string): Promise<void>;
  /** «Jeg er på vei» / «Jeg er framme» (helper). */
  /** `place`: only with ARRIVED, when the helper chose to share roughly where they are (0078). */
  setHelperStatus(proposalId: string, status: HelperStatus, place?: string): Promise<void>;
  getNoShowReport(id: string): Promise<NoShowReport>;
  /** The helper's side, within 48 hours. */
  explainNoShow(id: string, text: string): Promise<void>;
  /** ISO until when I can't give tilbud (two no-shows in 90 days), or null. */
  getMyTilbudPause(): Promise<string | null>;
  getAgreementForConversation(conversationId: string): Promise<AgreementSnapshot | null>;
  /** The open "nytt tidspunkt" proposal on an avtale, if any. */
  getAgreementTimeProposal(proposalId: string): Promise<AgreementTimeProposal | null>;
  proposeAgreementTime(proposalId: string, scheduledAt: string, scheduledText: string): Promise<AgreementTimeProposal>;
  /** ACCEPT / DECLINE by the other person, WITHDRAW by the one who proposed. */
  respondAgreementTime(id: string, answer: 'ACCEPT' | 'DECLINE' | 'WITHDRAW'): Promise<AgreementTimeProposal>;
  /** A finished avtale → a new oppdrag only that helper sees. Returns the new oppdrag's id. */
  requestHelpAgain(proposalId: string, input?: { when?: string; note?: string }): Promise<string>;
  /** Null until there are enough earlier tilbud in the category. */
  getPriceGuidance(categorySlug: string): Promise<PriceRange | null>;
  /** Se over and Publisert (0165): how many naboer hear about a new post of this type and category. */
  postReach(type: 'TASK_REQUEST' | 'SERVICE_OFFER', categorySlug: string): Promise<PostReach>;
  getGuardianLinks(): Promise<GuardianLinks>;
  /** Youth: a new code to give to a parent. */
  createGuardianCode(): Promise<string>;
  /** Foresatt: link with the youth's code. Returns the youth's name. */
  linkGuardian(code: string): Promise<string>;
  unlinkGuardian(linkId: string): Promise<void>;
  /** "Si fra når MinNabo kommer til min kommune". */
  joinKommuneWaitlist(kommune: string): Promise<void>;
  listMyAgreements(): Promise<AgendaItem[]>;
  instantBook(listingId: string): Promise<{ proposalId: string }>;
  getJobWorkspace(proposalId: string): Promise<JobWorkspace>;
  updateJobWorkspace(
    proposalId: string,
    action:
      | { kind: 'addChecklist'; text: string; who?: JobParty }
      | { kind: 'setChecklistWho'; itemId: string; who?: JobParty }
      | { kind: 'toggleChecklist'; itemId: string }
      | { kind: 'removeChecklist'; itemId: string }
      | { kind: 'addMaterial'; label: string; amountKr: number; payer?: MaterialPayer }
      | { kind: 'removeMaterial'; itemId: string }
      | { kind: 'addPhoto'; url: string; phase: JobPhotoPhase; caption?: string }
      | { kind: 'removePhoto'; itemId: string }
      | { kind: 'toggleTimer' }
      | { kind: 'stopTimer' },
  ): Promise<JobWorkspace>;

  // profile, verification, notifications, reviews
  getProfile(id: string): Promise<PublicProfile>;
  /** Phone (Vipps) and home notes – only for yourself or a counterpart on an accepted tilbud. */
  getSharedContact(profileId: string): Promise<SharedContact>;
  /** "Anbefal" is only for neighbours with a completed avtale together (0060). */
  canEndorse(profileId: string): Promise<boolean>;
  updateProfile(patch: UpdateProfilePatch): Promise<PublicProfile>;
  /** Median reply time in minutes ("Svarer vanligvis innen …"); null until there is enough history. */
  getReplyMinutes(profileId: string): Promise<number | null>;
  verify(kind: VerificationKind): Promise<PublicProfile>;
  listNotifications(): Promise<AppNotification[]>;
  markAllNotificationsRead(): Promise<void>;
  markNotificationRead(id: string): Promise<void>;
  /** Varsler «Merk som ulest», and Angre after «Merk alle som lest». */
  markNotificationsUnread(ids: string[]): Promise<void>;
  /** «Fjern varselet» on Varsler */
  deleteNotification(id: string): Promise<void>;
  /** «Angre» after «Fjern varselet»: puts the same notification back */
  restoreNotification(n: AppNotification): Promise<void>;
  listReviews(profileId: string): Promise<Review[]>;
  /** The reviewed person's public answer ("Svar fra …"). */
  replyToReview(reviewId: string, reply: string): Promise<Review>;
  getReliability(profileId: string): Promise<ReliabilityDetails>;
  listPortfolio(profileId: string): Promise<PortfolioItem[]>;
  /** `beforePath` / `afterPath` are storage paths (or URLs) in `listing-images`. */
  addPortfolioItem(input: {
    beforePath?: string;
    afterPath: string;
    title: string;
    place?: string;
    caption?: string;
    categorySlug?: string;
  }): Promise<PortfolioItem>;
  removePortfolioItem(id: string): Promise<void>;

  // completion & review
  getCompletion(agreementProposalId: string): Promise<CompletionConfirmation[]>;
  /** `agreedSumMinor`: the «Avtalt sum» I typed in (0155) – only for «Avtalt sum i år»; null clears it. */
  confirmCompletion(
    agreementProposalId: string,
    byProfileId: string,
    agreedSumMinor?: number | null,
  ): Promise<CompletionConfirmation[]>;
  /** The «Avtalt sum» I typed in on this avtale, in øre (0155); null when I gave none. Only I can read it. */
  getMyAgreedSum(agreementProposalId: string): Promise<number | null>;
  submitReview(input: SubmitReviewInput): Promise<Review>;
  /** Finished jobs I still have to review (0072) – oldest first. Until then no new oppdrag or tilbud. */
  listPendingReviews(): Promise<PendingReview[]>;
  reportNoShow(agreementProposalId: string, profileId: string): Promise<void>;
  /** A thank-you card after a finished job (0091); sending again changes it. */
  sendThankCard(proposalId: string, card: ThankCardKind, message?: string): Promise<ThankCard>;
  listThankCards(profileId: string): Promise<ThankCard[]>;
  /** «Året ditt på MinNabo». */
  getYearRecap(year: number): Promise<YearRecap>;
  /** «Avtalt sum i år»: agreed prices only. */
  getAgreedSum(year: number): Promise<AgreedSum>;
  getMyPoliceCertificate(): Promise<PoliceCertificate>;
  /** `path`: the file in the private police-certificates bucket. */
  submitPoliceCertificate(path: string): Promise<void>;
  hasPoliceCertificate(profileId: string): Promise<boolean>;
  listEndorsements(profileId: string): Promise<SkillEndorsement[]>;
  toggleEndorsement(profileId: string, skill: string): Promise<SkillEndorsement[]>;
  listFollowedProfileIds(): Promise<string[]>;
  toggleFollow(profileId: string): Promise<string[]>;
  listNoticeboard(kind?: NoticeKind): Promise<NoticeboardPost[]>;
  createNoticeboardPost(input: {
    kind: NoticeKind;
    title: string;
    body: string;
    place: string;
    municipality: string;
    /** storage path in `listing-images` */
    imagePath?: string;
    /** every photo, cover first (0099); takes over from imagePath */
    imagePaths?: string[];
    /** set → only members of this nabolag can read it; unset → the whole kommune */
    neighbourhoodId?: string;
    /** a dugnad people sign up for (0090) */
    isDugnad?: boolean;
    /** ISO */
    eventAt?: string;
    /** an arrangement (0101); DUGNAD also sets isDugnad */
    eventType?: EventType;
    /** «Avstemning»: 2–6 choices (0101) */
    pollOptions?: string[];
    /** a newer kind of oppslag (0108); kind is then GENERAL */
    topic?: NoticeTopic;
    /** posted as a lag / forening I run */
    organisationId?: string;
    /** an arrangement every week */
    repeatWeekly?: boolean;
    /** «Selges» (0191): price or «Gis bort», condition, category, pickup/delivery */
    sale?: SaleDetails;
  }): Promise<NoticeboardPost>;
  deleteNoticeboardPost(id: string): Promise<void>;
  /** «Merk som solgt» / «Ikke solgt likevel» – the seller only (0191). */
  setNoticeSold(id: string, sold: boolean): Promise<NoticeboardPost>;
  /** «Send melding» on a «Selges» oppslag: the private chat with the seller (made once, then reused). Returns its id. */
  startNoticeChat(noticeId: string): Promise<string>;
  /** The owner edits an oppslag, or marks it as done / open again. */
  updateNoticeboardPost(
    id: string,
    patch: { kind?: NoticeKind; title?: string; body?: string; imagePath?: string | null; imagePaths?: string[]; done?: boolean; sale?: SaleDetails },
  ): Promise<NoticeboardPost>;
  /** «Ja, det er fortsatt aktuelt»: the oppslag stays open and is asked again 14 days later (0099). */
  keepNotice(id: string): Promise<void>;
  /** Oppslagstavle "Svar": public comments under an oppslag, oldest first. */
  listNoticeComments(noticeId: string): Promise<NoticeComment[]>;
  /** `parentId` = reply to that answer (one level deep, 0099) */
  addNoticeComment(noticeId: string, body: string, parentId?: string): Promise<NoticeComment>;
  deleteNoticeComment(id: string): Promise<void>;
  /** Who has signed up for a dugnad (0090). */
  listDugnadSignups(noticeId: string): Promise<string[]>;
  /** Returns how many are signed up now. */
  setDugnadSignup(noticeId: string, join: boolean): Promise<number>;
  listSavedNoticeIds(): Promise<string[]>;
  /** A heart on an oppslag, or taking it back (0094). */
  toggleNoticeLike(noticeId: string, liked: boolean): Promise<void>;
  toggleSavedNotice(noticeId: string): Promise<string[]>;

  // community
  listPartners(): Promise<Partner[]>;
  listDonations(): Promise<Donation[]>;

  // konto
  /** Slett konto: anonymise + clean up (RPC), then close the login (edge function). */
  deleteMyAccount(reason?: string): Promise<void>;

  // innstillinger
  getMySettings(): Promise<MySettings>;
  updateNotificationPrefs(prefs: NotificationPrefs): Promise<MySettings>;
  /** Store this device's Expo push token. */
  registerPushToken(token: string, platform: 'ios' | 'android' | 'web'): Promise<void>;
  /** Sign-out: this phone stops getting the account's push notifications. */
  unregisterPushToken(token: string): Promise<void>;

  // personvern
  /** My consent log, newest first. */
  listConsentRecords(): Promise<ConsentRecord[]>;
  /** Turn the optional tips consent on/off – stored as a new timestamped row. */
  setTipsConsent(on: boolean): Promise<ConsentRecord>;

  // nabolag
  getNeighbourhood(municipality: string, place: string): Promise<NeighbourhoodInfo>;
  /** Up to three opted-in helpers in a kommune with the most finished jobs this month (0080). */
  neighbourhoodHighlights(municipality: string): Promise<NeighbourhoodHighlight[]>;
  /** The new profile says who invited it (0081); false when it doesn't count (too old, self, already set). */
  recordInvite(inviterId: string): Promise<boolean>;
  /** How many neighbours joined through this person's invite link – for «Verver». */
  inviteCount(profileId: string): Promise<number>;
  joinNeighbourhood(municipality: string, place: string): Promise<NeighbourhoodInfo>;
  leaveNeighbourhood(municipality: string, place: string): Promise<NeighbourhoodInfo>;
  /** My thread with «MinNabo», oldest first. */
  getMinNaboThread(): Promise<MinNaboMessage[]>;
  replyToMinNabo(body: string): Promise<void>;
  /** «Rist for å melde fra»: a problem report with an optional screenshot, to the MinNabo thread (0099). */
  reportProblem(input: { body: string; imagePath?: string; context?: string }): Promise<void>;
  /** Someone opened a listing (counted once per person, never the owner). Fire and forget. */
  recordListingView(listingId: string): Promise<void>;
  /** How many neighbours have opened my listing; null when it isn't mine. */
  listingViewCount(listingId: string): Promise<number | null>;
  /** `option` is 1-based. Voting again changes the vote. */
  voteMinNaboPoll(broadcastId: string, option: number): Promise<void>;
  markMinNaboRead(): Promise<void>;
  /** The nabolag in a kommune; without a kommune, the ones I am in. */
  listNabolag(municipality?: string): Promise<NabolagSummary[]>;
  joinNabolag(id: string): Promise<void>;
  leaveNabolag(id: string): Promise<void>;

  // saved listings & searches
  listSavedListingIds(): Promise<string[]>;
  toggleSavedListing(listingId: string): Promise<string[]>;
  listSavedSearches(): Promise<SavedSearchRecord[]>;
  addSavedSearch(input: Omit<SavedSearchRecord, 'id' | 'createdAt'>): Promise<SavedSearchRecord>;
  setSavedSearchAlert(id: string, alert: boolean): Promise<void>;
  /** "Kjør søk" – resets "nye treff" and sets "sist kjørt". */
  markSavedSearchRun(id: string): Promise<void>;
  removeSavedSearch(id: string): Promise<void>;

  // safety
  listReports(): Promise<Report[]>;
  submitReport(input: SubmitReportInput): Promise<Report>;
  resolveReport(reportId: string): Promise<Report>;
  listBlockedProfileIds(): Promise<string[]>;
  /** profile id → when I blocked them (Blokkerte «blokkert 14. des»); the ids themselves come from listBlockedProfileIds. */
  listBlockedSince(): Promise<Record<string, string>>;
  toggleBlock(profileId: string): Promise<string[]>;
  submitBusinessProfile(input: {
    orgNr: string;
    companyName: string;
    contactPerson: string;
    email: string;
    phone: string;
    categorySlugs: string[];
  }): Promise<void>;
  /** My own business registration, or null when I haven't registered. */
  getMyBusinessProfile(): Promise<BusinessProfile | null>;

  // --- 0101: utvidelse ---
  /** «Gjør avtalen fast»: every 7, 14 or 28 days, optionally until a date (YYYY-MM-DD). */
  setAgreementRepeat(proposalId: string, everyDays: 7 | 14 | 28, until?: string | null): Promise<void>;
  endAgreementRepeat(proposalId: string): Promise<void>;
  /** «Denne gangen er gjort» for one visit of a fast avtale. */
  markAgreementVisit(proposalId: string, visitAt: string): Promise<void>;
  /** The visits marked as done, ISO, newest first. */
  listAgreementVisits(proposalId: string): Promise<string[]>;
  /** «Skriv oppdraget fra et bilde» (edge function draft-from-photo). */
  draftFromPhoto(imagePath: string): Promise<PhotoDraft>;
  /** «Jeg vil ha den» on «Gis bort»: join or leave the queue; returns my place (0 = not in it). */
  reserveNotice(noticeId: string, join: boolean): Promise<number>;
  noticeQueue(noticeId: string): Promise<NoticeQueue>;
  /** The owner's view of the queue, first first. */
  listNoticeReservations(noticeId: string): Promise<NoticeReservation[]>;
  /** The owner: the one at the front took it (closes the oppslag), or didn't come (the next gets it). */
  settleReservation(noticeId: string, taken: boolean): Promise<void>;
  setEventRsvp(noticeId: string, status: RsvpStatus | null): Promise<void>;
  eventRsvps(noticeId: string): Promise<EventRsvps>;
  /** «Hvor mange kommer dere?» on my own «Kommer», 1–8 (0135). Returns the people coming now. */
  setEventParty(noticeId: string, size: number): Promise<number>;
  voteNoticePoll(noticeId: string, option: number | null): Promise<void>;
  noticePoll(noticeId: string): Promise<NoticePoll | null>;
  listNoticeReactions(noticeId: string): Promise<NoticeReaction[]>;
  setNoticeReaction(noticeId: string, emoji: NoticeReactionEmoji, on: boolean): Promise<void>;
  canUseEventChat(noticeId: string): Promise<boolean>;
  listEventMessages(noticeId: string): Promise<EventMessage[]>;
  postEventMessage(noticeId: string, body: string): Promise<EventMessage>;
  /** «Vis på norsk» (edge function translate-message). */
  translateMessage(messageId: string): Promise<string>;
  /** «Ting jeg låner ut»: one person's list, or every item in a kommune. */
  listLendItems(filter: { ownerId?: string; municipality?: string }): Promise<LendItem[]>;
  /** One thing, e.g. the one behind a «Lån ut» oppslag; null when it is gone or hidden from me. */
  getLendItem(id: string): Promise<LendItem | null>;
  /** Also writes its «Lån ut» oppslag (the database does it, 0107). `neighbourhoodId` only on a new thing. */
  saveLendItem(input: LendItemInput): Promise<LendItem>;
  deleteLendItem(id: string): Promise<void>;
  requestLend(itemId: string, fromDate: string, toDate: string, note?: string): Promise<void>;
  /** Requests I sent and requests for my things. */
  listLendRequests(): Promise<LendRequest[]>;
  /** `reply`: the owner's short answer, e.g. where to pick it up (0104) */
  respondLend(id: string, status: 'ACCEPTED' | 'DECLINED' | 'CANCELLED', reply?: string): Promise<void>;
  /** The days a thing is lent out from today on (0104). */
  lendBusyDays(itemId: string): Promise<LendBusy[]>;
  profileCategoryJobs(profileId: string): Promise<CategoryJobs[]>;
  myHousehold(): Promise<Household>;
  householdInviteCode(): Promise<string>;
  householdJoin(code: string): Promise<void>;
  householdLeave(): Promise<void>;
  /** The partner's code for helpers; null unless I have finished a job as a helper. */
  partnerHelperCode(partnerId: string): Promise<string | null>;
  /** For a foresatt: the youths I follow, their coming avtaler and «Trygg tur». */
  guardianOverview(): Promise<GuardianYouth[]>;
  /** Reviews I was given that still wait for a moderator (0185). */
  listMyPendingReviews(): Promise<ReviewAwaitingCheck[]>;
}
