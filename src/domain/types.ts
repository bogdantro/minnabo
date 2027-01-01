import type { NoticeTopic } from './community';
import type { Price } from './price';
import type { ProposalStatus } from './proposalMachine';

export type { Price } from './price';
export type { ProposalStatus } from './proposalMachine';

/**
 * A listing is always one of two explicit types. The type is a stored field
 * and is NEVER inferred from the listing text (spec §7, §23).
 */
export type ListingType = 'TASK_REQUEST' | 'SERVICE_OFFER';

/** What the user wants to use MinNabo for (onboarding + profile). */
export type Purpose = 'NEED_HELP' | 'WANT_JOBS' | 'BOTH';

/** HOURLY (0086): the amount is kr per hour – «300 kr / t». */
export type PriceMode = 'FIXED' | 'BUDGET' | 'FROM' | 'BY_AGREEMENT' | 'HOURLY';

export type Category = {
  id: string;
  slug: string;
  label: string;
  /** Feather icon name */
  icon: string;
};

export type LocationInfo = {
  municipality: string;
  place: string;
  /** approximate distance from the current user, in km */
  distanceKm?: number;
};

export type VerificationKind = 'PHONE' | 'EMAIL' | 'BUSINESS';

export type Verification = {
  kind: VerificationKind;
  verified: boolean;
  /** what was actually checked — shown to the user (spec §16) */
  explanation: string;
  /** ISO timestamp when it was confirmed */
  verifiedAt?: string;
};

export type Rating = { average: number; count: number };

export type PublicProfile = {
  id: string;
  displayName: string;
  avatarUrl?: string;
  initials: string;
  rating?: Rating;
  /** e.g. "2026" */
  memberSince: string;
  /** ISO – when the account was created ("Medlem siden mars 2024") */
  memberSinceDate?: string;
  /** presentation pills */
  languages?: string[];
  hasCar?: boolean;
  /** "Kvelder etter kl. 17" */
  availabilityText?: string;
  location: LocationInfo;
  verifications: Verification[];
  isBusiness: boolean;
  /** 'admin' unlocks the moderation panel; server-enforced regardless */
  role?: 'user' | 'admin';
  presentation?: string;
  services?: string[];
  categorySlugs?: string[];
  completedTasks?: number;
  /** ISO timestamp when onboarding was completed; undefined = not yet onboarded */
  onboardedAt?: string;
  /** the user's own search radius preference (own profile only) */
  maxDistanceKm?: number;
  purpose?: Purpose;
  /** holiday mode: listings hidden from others, chat auto-replies you're away */
  paused?: boolean;
  /** ISO – Feriemodus ends then (0125); unset = until the person switches it off */
  pausedUntil?: string;
  /** set for youth accounts (under 18) – shown as "Ungdomskonto · 16 år" on their offers */
  youthAge?: number;
  /** Meny "Tilgjengelig for småjobber" – off = no match notifications */
  availableForJobs?: boolean;
  /** weekdays usually free, 0 = søndag … 6 = lørdag (0082) – «Ledig helg» */
  availableWeekdays?: number[];
  /** Personvern «Vis meg blant de mest hjelpsomme» (0080) – off unless the person turns it on */
  highlightOptIn?: boolean;
  /** Personvern «Vis meg på Nabolag» (0180): off = not in the member faces or «Nye naboer». Unset = on. */
  showOnNabolag?: boolean;
  /** "about my home" — pets, stairs, parking; reused across the person's tasks */
  homeNotes?: string;
  /** neighbour endorsements of specific skills */
  endorsements?: SkillEndorsement[];
  /** before/after photos from past jobs (helper profiles) */
  portfolio?: string[];
  /** phone number — only shared once you have an agreement together */
  phone?: string;
  /** reliability: shows-up / on-time / completes, distinct from the star rating */
  reliability?: ReliabilityStats;
};

export type NoticeKind = 'GIVEAWAY' | 'LOST_FOUND' | 'TOOL_LEND' | 'GENERAL';

/** «Selges» (0191): what shape the thing is in, what kind of thing it is, and how the buyer gets it. */
export type SaleCondition = 'NEW' | 'LIKE_NEW' | 'GOOD' | 'USED' | 'NEEDS_FIX';
export type SaleCategory = 'FURNITURE' | 'CLOTHES' | 'ELECTRONICS' | 'SPORT' | 'KIDS' | 'HOME' | 'GARDEN' | 'TOOLS' | 'VEHICLE' | 'OTHER';
export type SaleDelivery = 'PICKUP' | 'DELIVERY' | 'BOTH';
export type SaleDetails = {
  /** whole kroner; unset when it is given away */
  price?: number;
  /** «Gis bort» – free */
  free: boolean;
  /** «Prisen kan diskuteres» */
  negotiable: boolean;
  condition?: SaleCondition;
  category?: SaleCategory;
  delivery?: SaleDelivery;
};

export type NoticeboardPost = {
  id: string;
  kind: NoticeKind;
  title: string;
  body: string;
  authorProfileId: string;
  place: string;
  municipality: string;
  createdAt: string;
  /** optional photo (Oppslagstavle) */
  imageUrl?: string;
  /** "N svar" – comments under the oppslag */
  replies?: number;
  /** ISO – the owner marked it as done ("Avsluttet"); no new comments */
  doneAt?: string;
  /** ISO – set when the owner edited it */
  editedAt?: string;
  /** set → only for the members of this nabolag; unset → the whole kommune */
  neighbourhoodId?: string;
  /** a dugnad people sign up for (0090) */
  isDugnad?: boolean;
  /** ISO – when the dugnad is */
  eventAt?: string;
  /** every photo, cover first (0099); imageUrl is the first of them */
  imageUrls?: string[];
  /** storage paths, same order as imageUrls (kept when editing) */
  imagePaths?: string[];
  /** an arrangement (0101): dugnad is one kind */
  eventType?: EventType;
  /** «Avstemning» (0101): 2–6 choices */
  pollOptions?: string[];
  pollClosesAt?: string;
  /** the owner was asked «Er oppslaget fortsatt aktuelt?» (0099) */
  stillAskedAt?: string;
  /** closed by itself after 21 days without an answer: can be opened again */
  autoClosed?: boolean;
  /** hearts on the oppslag (0094) */
  likes?: number;
  likedByMe?: boolean;
  /** a «Lån ut» oppslag is a thing on Utlån too (0107): borrowing goes through it */
  lendItemId?: string;
  /** a newer kind of oppslag (0108), stored on a GENERAL oppslag */
  topic?: NoticeTopic;
  /** ISO – overskuddsmat and strømbrudd close by themselves then */
  expiresAt?: string;
  /** ISO – a vert pinned it to the top of the nabolag */
  pinnedAt?: string;
  /** posted by a lag / forening (0108) */
  organisationId?: string;
  /** an arrangement from a partner (set in Admin) */
  partnerId?: string;
  /** an arrangement that happens every week */
  repeatWeekly?: boolean;
  /** «Selges» (0191): stored on a GENERAL oppslag, so older apps show it as a normal one */
  sale?: SaleDetails;
  /** ISO – the seller marked it «Solgt» */
  soldAt?: string;
};

/** A public question on a post, and the owner's answer (0088). */
export type ListingQuestion = {
  id: string;
  listingId: string;
  authorId: string;
  body: string;
  answer?: string;
  answeredAt?: string;
  createdAt: string;
};

export type ThankCardKind = 'STRONG' | 'KIND' | 'SAVED' | 'PRECISE' | 'TIDY';

/** A thank-you card after a finished job (0091), shown on the profile. */
export type ThankCard = {
  id: string;
  proposalId: string;
  fromProfileId: string;
  toProfileId: string;
  card: ThankCardKind;
  message?: string;
  createdAt: string;
};

/** «Året ditt på MinNabo»: my own numbers for one year. */
export type YearRecap = {
  year: number;
  helped: number;
  gotHelp: number;
  neighbours: number;
  topCategory?: string;
  /** how many of my jobs were in the top category (0155): «6 av jobbene var snømåking» */
  topCategoryJobs?: number;
  thanks: number;
  stars?: number;
};

/** «Avtalt sum i år»: agreed prices from finished jobs, never what was actually paid (rule 4). */
export type AgreedSum = {
  year: number;
  totalMinor: number;
  jobs: number;
  /** `items` (0155): the person's jobs grouped by title – «Måke innkjørsel», 4 ganger, 1 600 kr */
  people: { name: string; minor: number; jobs: number; items?: { title: string; count: number; minor: number }[] }[];
};

export type PoliceCertificate = {
  status: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
  decidedAt?: string;
  rejectionReason?: string;
};

/** A public comment under an oppslag. */
export type NoticeComment = {
  id: string;
  noticeId: string;
  /** set on a reply to another answer: the first answer in that little thread (0099) */
  parentId?: string;
  authorProfileId: string;
  body: string;
  createdAt: string;
};

/** A sponsor shown on Fellesskap. Deals and payment are handled outside the app. */
export type Partner = {
  id: string;
  name: string;
  tagline: string;
  url: string | null;
  /** absolute logo URL; null → dashed placeholder */
  logoUrl: string | null;
  municipality: string | null;
  /** has an active placement on Fellesskap → shown as a main partner */
  featured: boolean;
  /** the partner's line of business (categories.slug) – shown under the name */
  categorySlug?: string | null;
  /** "Lokal helt" – the middle level: a card that opens the short information sheet */
  localHero?: boolean;
  // --- shown on a hovedpartner's own page ---
  about?: string;
  /** what they offer the neighbours */
  offer?: string;
  address?: string;
  phone?: string;
  email?: string;
  openingHours?: string;
  coverUrl?: string;
  gallery?: string[];
  /** the partner's own price list (0070), e.g. { name: 'Herreklipp', price: 'fra 450 kr' } */
  /** «Fordeler for hjelpere» (0101); the code is fetched separately and only shown to helpers */
  helperOffer?: string;
  helperOfferUntil?: string;
  prices?: PartnerPrice[];
};

export type PartnerPrice = { name: string; price: string };

/** A donation that has actually been transferred (only those are shown). */
export type Donation = {
  id: string;
  recipient: string;
  amountKr: number;
  period: string;
  transferredAt: string;
  /** what the money did, told by the lag (0108) */
  storyTitle?: string;
  storyBody?: string;
  storyImageUrl?: string;
  municipality?: string;
  organisationId?: string;
};

export type SkillEndorsement = {
  skill: string;
  count: number;
  /** whether the viewing user has endorsed this skill */
  byMe?: boolean;
};

export type ReliabilityStats = {
  /** completed agreements counted toward the score */
  completed: number;
  /** times the other party reported this person as a no-show */
  noShows: number;
  /** 0–100; undefined when there isn't enough history yet */
  score?: number;
};

/** Pålitelighet over the last 12 months; a percentage is undefined until there is enough history. */
export type ReliabilityDetails = { completed: number; showsUp?: number; onTime?: number; completes?: number };

/** One job in the portfolio: an "after" photo, usually with a "before". */
export type PortfolioItem = {
  id: string;
  profileId: string;
  beforeUrl?: string;
  afterUrl: string;
  title: string;
  place?: string;
  caption?: string;
  categorySlug?: string;
  /** ISO date */
  doneAt?: string;
  createdAt: string;
};

export type ListingImage = { id: string; url: string };

export type TaskRecurrence = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';

export type TaskDetails = {
  description: string;
  equipment?: string;
  meetingNote?: string;
  durationText?: string;
  scheduledText?: string;
  /** unpaid community help — no price, shows a "Dugnad" badge */
  isDugnad?: boolean;
  /** the task repeats on this cadence */
  recurrence?: TaskRecurrence;
  /** category-specific intake answers (floors, rooms, pets …) */
  intake?: { label: string; value: string }[];
  /** yyyy-mm-dd: the days it can be done (0086); undefined on old oppdrag with a free-text time */
  scheduledDays?: string[];
};

export type ServiceOfferDetails = {
  about: string;
  experienceYears?: number;
  /** Erfaring in total months (0076); 18 = 1 år og 6 mnd */
  experienceMonths?: number;
  completedJobs?: number;
  services: string[];
  availabilityText?: string;
  equipmentText?: string;
  maxDistanceKm?: number;
  /** weekday indices the helper is usually available (0 = Sun … 6 = Sat) */
  availableWeekdays?: number[];
  /** helper accepts direct bookings without a proposal round-trip */
  instantBook?: boolean;
};

export type ListingStatus =
  | 'DRAFT'
  | 'PUBLISHED'
  | 'RECEIVING_OFFERS'
  | 'OFFER_ACCEPTED'
  | 'AGREED'
  | 'IN_PROGRESS'
  | 'COMPLETION_SENT'
  | 'COMPLETED'
  | 'REVIEWED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'REMOVED'
  // service offer states
  | 'ACTIVE'
  | 'PAUSED'
  | 'ARCHIVED';

/** "Foreslå nytt tidspunkt" on an avtale: one side proposes, the other answers. */
export type AgreementTimeProposal = {
  id: string;
  proposalId: string;
  proposedBy: string;
  /** ISO */
  scheduledAt: string;
  scheduledText: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN';
};

/** What earlier tilbud in a category usually land on, in kroner. */
export type PriceRange = { low: number; high: number; sampleSize: number };

/** «38 naboer i nærheten får beskjed» (0165): how many would hear about a new post now, and up to three faces (adults only). */
export type PostReach = { count: number; ids: string[] };

/** Foresatt ↔ ungdomskonto. */
export type GuardianLinks = {
  /** I am a youth account */
  youth: boolean;
  /** my open invitation code (youth) */
  code?: { code: string; expiresAt: string };
  /** my foresatte (youth) */
  guardians: { id: string; name: string }[];
  /** the youths I follow (foresatt) */
  youths: { id: string; name: string; age?: number }[];
};

export type Listing = {
  id: string;
  /** sent to one helper ("Be om hjelp igjen") – only they and the owner see it */
  invitedProfileId?: string;
  type: ListingType;
  title: string;
  category: Category;
  price?: Price;
  priceMode: PriceMode;
  location: LocationInfo;
  images: ListingImage[];
  owner: PublicProfile;
  /** ISO timestamp */
  createdAt: string;
  status: ListingStatus;
  task?: TaskDetails;
  offer?: ServiceOfferDetails;
  saved?: boolean;
  /** "Hvem kan gi tilbud" – everyone, or only Vipps-verified neighbours */
  offerAudience?: 'ALL' | 'VERIFIED';
  /** "Maks avstand" for helpers, km */
  maxDistanceKm?: number;
  /** estimated duration in minutes (from the wizard's hours) */
  estimatedMinutes?: number;
  /** ISO – set when the owner edited it after publishing */
  editedAt?: string;
  /** ISO – «Haster»: shown first in the feed until this moment (see domain/urgent.ts) */
  urgentUntil?: string;
  /** «Antall hjelpere» (0086): the oppdrag stays open until this many are agreed */
  helpersNeeded?: number;
  /** ISO – «Send til faste hjelpere først»: only the helpers the owner follows see it until then */
  firstToFollowedUntil?: string;
  /** «Del hjelperen med naboene» (0108): neighbours on the street can join a snømåking / hage oppdrag */
  sharedStreet?: boolean;
  /** posted in senior mode: «Hjelp for eldre» on the card (0110) */
  fromSenior?: boolean;
  /**
   * Set by MinNabo's moderation; only the owner ever receives a hidden oppdrag.
   * `pendingReview`: a first oppdrag waiting for approval (shown as "Venter på godkjenning", not as hidden).
   */
  moderation?: { hidden: boolean; reason?: string; pendingReview: boolean };
};

// ---------------------------------------------------------------------------
// Proposals (tilbud) and agreements
// ---------------------------------------------------------------------------

export type ProposalPriceKind = 'APPROX' | 'FIXED';

export type Proposal = {
  id: string;
  listingId: string;
  conversationId: string;
  /** who sent the proposal */
  fromProfileId: string;
  /** who can accept/decline it */
  toProfileId: string;
  price: Price;
  /** «Omtrentlig pris» (default) or «Fast pris» (0130): «ca. 550 kr» vs «550 kr» */
  priceKind?: ProposalPriceKind;
  message?: string;
  scheduledText?: string;
  caveats?: string;
  status: ProposalStatus;
  createdAt: string;
  /** ISO – the offered day/time as a real timestamp (scheduledText stays the display text) */
  scheduledAt?: string;
  /** "ca. 5 t" – the helper's own estimate */
  durationText?: string;
  /** ISO – when it was accepted or declined */
  respondedAt?: string;
  /** ISO – when the recipient first opened it */
  seenAt?: string;
  /** ISO – "Tilbudet gjelder til …" */
  expiresAt?: string;
  /** the avtale whose helper didn't come (0074) – this tilbud was asked «Gjelder den fortsatt?» */
  rescueFrom?: string;
  /** ISO – the sender answered «Ja, jeg kan i dag» */
  availableTodayAt?: string;
};

export type AgreementSnapshot = {
  proposalId: string;
  listingId: string;
  price: Price;
  scheduledText?: string;
  description: string;
  caveats?: string;
  agreedAt: string;
  scheduledAt?: string;
  durationText?: string;
  /** set when one of the parties called the agreement off */
  cancelledAt?: string;
  cancelReason?: string;
  /** ISO – «Bekreft at du kommer» (0074) */
  helperConfirmedAt?: string;
  /** «Jeg er på vei» / «Jeg er framme» */
  helperStatus?: HelperStatus;
  helperStatusAt?: string;
  /** «Jeg er framme» with a place the helper chose to share: street + town, never a number (0078) */
  helperStatusPlace?: string;
  /** ISO – when the helper was asked to confirm */
  confirmRequestedAt?: string;
  /** ISO – the owner was told the helper hasn't confirmed / answered */
  ownerWarnedAt?: string;
  /** «Fast avtale» (0101): every 7, 14 or 28 days from scheduledAt */
  repeatEveryDays?: 7 | 14 | 28;
  /** the last day of the season, YYYY-MM-DD */
  repeatUntil?: string;
  repeatEndedAt?: string;
};

export type HelperStatus = 'ON_THE_WAY' | 'ARRIVED';

/** What the owner says happened (0074). HELPER_CANCELLED = the helper called it off close to the job. */
export type NoShowReason = 'NO_SHOW' | 'NO_REPLY' | 'LATE' | 'HELPER_CANCELLED';
/** PENDING: the helper has 48 hours to explain · DISPUTED: explained, MinNabo decides · COUNTED / DISMISSED */
export type NoShowStatus = 'PENDING' | 'DISPUTED' | 'COUNTED' | 'DISMISSED';

export type NoShowReport = {
  id: string;
  proposalId: string;
  reason: NoShowReason;
  status: NoShowStatus;
  /** 1 = a full no-show, 0.5 = mild (late, or cancelled within 24 hours) */
  weight: number;
  /** ISO – when it counts if not explained */
  countsAt: string;
  createdAt: string;
  explanation?: string;
  explainedAt?: string;
  reporterName: string;
  reportedName: string;
  iAmReported: boolean;
  listingTitle: string;
};

/** CLIENT = the one who posted the oppdrag, HELPER = the one who gave the tilbud. */
export type JobParty = 'CLIENT' | 'HELPER';
/** Who sorts out a material: the client buys it, the helper brings it, or the helper pays and is paid back. */
export type MaterialPayer = 'CLIENT' | 'HELPER' | 'HELPER_OUTLAY';
export type JobPhotoPhase = 'BEFORE' | 'AFTER' | 'DURING';
/** `who` undefined = "Felles". */
export type ChecklistItem = { id: string; text: string; done: boolean; who?: JobParty };
export type MaterialItem = { id: string; label: string; amountKr: number; payer?: MaterialPayer };
export type JobPhoto = { id: string; url: string; phase: JobPhotoPhase; caption?: string; /** ISO */ at?: string };

/** Shared working state for one agreement, on the day the job happens. */
export type JobWorkspace = {
  proposalId: string;
  checklist: ChecklistItem[];
  materials: MaterialItem[];
  photos: JobPhoto[];
  /** epoch ms when the timer was last started, or null when paused */
  timerStartedAt: number | null;
  /** accumulated tracked time in ms */
  timerAccumMs: number;
  /** epoch ms of the very first start ("Startet kl."), or null */
  firstStartedAt: number | null;
  /** finished pauses in ms; a running pause is `pausedAt` → now */
  pausedMs: number;
  pausedAt: number | null;
  /** epoch ms when "Stopp" was pressed, or null */
  timerStoppedAt: number | null;
};

/** One row in "Mine avtaler" — an accepted proposal the current user is part of. */
export type AgendaItem = {
  proposalId: string;
  listingId: string;
  listingTitle: string;
  counterpartId: string;
  price: Price;
  scheduledText?: string;
  scheduledAt?: string;
  durationText?: string;
  agreedAt: string;
  fullyCompleted: boolean;
  /** HELPER = I sent the accepted offer ("Du hjelper"); CLIENT = it's my oppdrag ("Du får hjelp") */
  role: 'HELPER' | 'CLIENT';
  cancelled: boolean;
  /** the rating I gave the other party, if I've reviewed */
  myRating?: number;
  /** the helper said «Jeg kommer» (0074) – «Bekreftet» on Mine avtaler */
  helperConfirmedAt?: string;
  /** on the way / arrived – the live «Pågår» card */
  helperStatus?: HelperStatus;
};

// ---------------------------------------------------------------------------
// Conversations and messages
// ---------------------------------------------------------------------------

export type ConversationStatusTag = 'NEW_OFFER' | 'OFFER_ACCEPTED' | 'REVISION_PENDING' | null;

export type MessageDelivery = 'SENT' | 'DELIVERED' | 'READ';

/** The card under a link in the chat, made by the link-preview edge function. */
export type LinkPreview = { url: string; host: string; title: string; description: string | null; site: string | null; image: string | null };

export type Message = {
  id: string;
  conversationId: string;
  authorProfileId: string;
  /** plain text body; empty when kind !== 'TEXT' */
  text: string;
  kind: 'TEXT' | 'PROPOSAL' | 'SYSTEM' | 'IMAGE' | 'AUDIO';
  proposalId?: string;
  /** image url when kind === 'IMAGE', sound file when kind === 'AUDIO' */
  attachmentUrl?: string;
  /** length of a voice message (AUDIO) in milliseconds */
  audioMs?: number;
  /** storage path of a chat photo that is still being sent (retry / outbox) */
  attachmentPath?: string;
  createdAt: string;
  delivery: MessageDelivery;
  /** ISO – when the other person had read up to this message (READ only), for «Sett kl. 14:02» */
  readAt?: string;
  /** client-side only: an optimistic message still in flight */
  pending?: boolean;
  /** client-side only: the send failed and can be retried */
  failed?: boolean;
  /** emoji → the profile ids that reacted with it */
  reactions?: Record<string, string[]>;
  /** pinned to the top of the conversation (only one per conversation) */
  pinned?: boolean;
  /** the message this one answers (0089) */
  replyToId?: string;
  /** ISO – the author deleted it; the bubble says «Meldingen ble slettet» */
  deletedAt?: string;
  /** a voice message written out as text */
  /** «Vis på norsk» (0101): made once, kept for both */
  translationNb?: string;
  transcript?: string;
  /** ISO – changed by its author within 15 minutes («redigert», 0109) */
  editedAt?: string;
  /** a short video or a PDF on a TEXT message (0109); attachmentUrl is the file */
  attachmentKind?: 'VIDEO' | 'FILE';
  fileName?: string;
};

// ---------------------------------------------------------------------------
// Reviews, completion, notifications
// ---------------------------------------------------------------------------

export type Review = {
  id: string;
  agreementProposalId: string;
  listingId: string;
  fromProfileId: string;
  toProfileId: string;
  rating: number;
  comment?: string;
  /** structured quick-tags, e.g. "Punktlig", "Ryddig" */
  tags?: string[];
  createdAt: string;
  /** public answer from the person who was reviewed */
  reply?: string;
  repliedAt?: string;
  /** PENDING: a review a youth gave or got waits for a moderator (0094) */
  approval?: 'PENDING' | 'APPROVED' | 'REJECTED';
  /** photos of the finished job (0099) */
  imageUrls?: string[];
};

/** A review I was given that waits for a moderator (0094, 0185): who, which job and when – never the words. */
export type ReviewAwaitingCheck = { id: string; fromProfileId: string; listingId: string; createdAt: string };

export type ReportTargetType =
  | 'USER'
  | 'LISTING'
  | 'PROPOSAL'
  | 'MESSAGE'
  | 'REVIEW'
  /** a comment under an oppslag */
  | 'COMMENT';

export type Report = {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  details?: string;
  byProfileId: string;
  createdAt: string;
  status?: 'OPEN' | 'RESOLVED';
  /** ISO – a moderator has picked the report up ("Under behandling") */
  claimedAt?: string;
};

export type Block = {
  byProfileId: string;
  blockedProfileId: string;
  createdAt: string;
};

export type CompletionConfirmation = {
  agreementProposalId: string;
  byProfileId: string;
  confirmedAt: string;
};

export type NotificationKind =
  | 'NEW_MESSAGE'
  | 'NEW_OFFER'
  | 'OFFER_CHANGED'
  | 'OFFER_WITHDRAWN'
  | 'OFFER_ACCEPTED'
  | 'OFFER_DECLINED'
  | 'AGREED_TIME'
  | 'COMPLETION_REQUESTED'
  | 'REVIEW_RECEIVED'
  | 'MODERATION'
  | 'AGREEMENT_CANCELLED'
  | 'NEW_MATCH'
  | 'NOTICE_REPLY'
  /** a new oppslag in one of my nabolag (0067) */
  | 'NABOLAG_POST'
  /** job-day messages: confirm, on the way, not answered (0074) */
  | 'JOB_DAY'
  /** a no-show report, its explanation or MinNabo's decision (0074) */
  | 'NO_SHOW';

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  /** deep-link target within the app */
  route?: string;
  /** the person it is from (0140); undefined for MinNabo's own notifications, which show the logo */
  actor?: { id: string; name: string; initials: string; avatarUrl?: string };
};

export type Conversation = {
  id: string;
  listing: Pick<Listing, 'id' | 'title' | 'type'> & {
    place: string;
    imageUrl?: string;
    /** the category tile when there is no photo (Meldinger 2027) */
    categorySlug?: string;
  };
  /** set when the chat is about an oppslag (Oppslagstavle "Svar") instead of an oppdrag; `listing.id` is then '' */
  notice?: { id?: string; title: string };
  /** the other participant, from the current user's point of view */
  counterpart: PublicProfile & { online?: boolean };
  lastMessagePreview: string;
  lastMessageAt: string;
  unread: boolean;
  /** messages from the other person since I last read; undefined when unknown */
  unreadCount?: number;
  /** I wrote the last message ("Du: …") */
  lastMessageMine?: boolean;
  /** when the last message is mine: sent / delivered / read (the ticks in Innboks) */
  lastMessageDelivery?: MessageDelivery;
  statusTag: ConversationStatusTag;
  /** I archived it (0089); a new message brings it back */
  archived?: boolean;
  /** Innboks filter: 'client' = I get help, 'helper' = I help. Undefined on chats about an oppslag. */
  role?: 'client' | 'helper';
  /** mine only (0109): pinned to the top, snoozed or muted until a time (ISO) */
  pinnedAt?: string;
  snoozedUntil?: string;
  mutedUntil?: string;
};

export type ListingFilter = {
  type?: ListingType;
  categorySlug?: string;
  /** several categories (Søk's filter); takes precedence over `categorySlug` */
  categorySlugs?: string[];
  maxDistanceKm?: number;
  /** kommune allow-list; undefined/empty = no location filtering */
  municipalities?: string[];
  query?: string;
  verifiedOnly?: boolean;
  /** the rest of Søk's filter, kept so «Kjør søk» on a saved search restores it */
  when?: 'TODAY' | 'TOMORROW' | 'THIS_WEEK' | 'WEEKEND' | 'NEXT_WEEK';
  minBudgetKr?: number;
  urgentOnly?: boolean;
  /** «Etter jobb» (2027): only posts that say they can be done in the evening */
  afterWork?: boolean;
  /** the reach the search was saved with, so «Kjør søk» says «Lillehammer + nabokommuner» again */
  reach?: 0 | 1 | 2;
};

export type ListingSort = 'RELEVANCE' | 'DISTANCE' | 'NEWEST' | 'PRICE';

// ---------------------------------------------------------------- 0101 expansion
export type EventType = 'DUGNAD' | 'LOPPEMARKED' | 'QUIZ' | 'FEST' | 'MOTE' | 'TUR' | 'ANNET';
/** «Kommer» / «Kanskje» / «Kan ikke» (0135). Only GOING and MAYBE are in the group chat and the counts. */
export type RsvpStatus = 'GOING' | 'MAYBE' | 'NOT_GOING';
/** One answer on an arrangement: «Kan ikke» is never listed (only your own is known, as `mine`). */
export type EventAnswer = { profileId: string; status: 'GOING' | 'MAYBE'; party: number };
export type EventRsvps = {
  /** answers «Kommer» (one per person who answered) */
  going: number;
  maybe: number;
  mine: RsvpStatus | null;
  goingIds: string[];
  /** «{n} kommer»: people coming, with «Hvor mange kommer dere?» counted in (0135) */
  people: number;
  /** my own «Hvor mange kommer dere?» (1 when I haven't said) */
  myParty: number;
  /** everyone who answered «Kommer» or «Kanskje», in the order they answered */
  answers: EventAnswer[];
};
/** «Kommer» and «Kanskje» are in the arrangement's group chat; «Kan ikke» is not. */
export const inEventChat = (status: RsvpStatus | null | undefined): boolean => status === 'GOING' || status === 'MAYBE';
export type NoticePoll = { counts: number[]; total: number; mine: number | null };
export type NoticeQueue = { waiting: number; mine: '' | 'QUEUED' | 'OFFERED' | 'TAKEN' | 'SKIPPED'; position: number };
export type NoticeReservation = { profileId: string; status: 'QUEUED' | 'OFFERED' | 'TAKEN' | 'SKIPPED'; createdAt: string };
export type NoticeReactionEmoji = '👍' | '😂' | '😮' | '🙏' | '🎉';
export type NoticeReaction = { profileId: string; emoji: NoticeReactionEmoji };
export type EventMessage = { id: string; noticeId: string; authorProfileId: string; body: string; createdAt: string };
export type PhotoDraft = { categorySlug: string; title: string; description: string };
export type LendCategory = 'VERKTOY' | 'HAGE' | 'FRITID' | 'KJOKKEN' | 'TRANSPORT' | 'ANNET';
export type LendItem = {
  id: string;
  ownerId: string;
  title: string;
  category: LendCategory;
  note?: string;
  imagePath?: string;
  imageUrl?: string;
  municipality: string;
  active: boolean;
  createdAt: string;
  /** its «Lån ut» oppslag on Oppslagstavla (0107) */
  noticeId?: string;
  /** set → only for the members of this nabolag, like an oppslag (0107) */
  neighbourhoodId?: string;
};
export type LendRequestStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED';
export type LendRequest = {
  id: string;
  itemId: string;
  itemTitle: string;
  ownerId: string;
  borrowerId: string;
  fromDate: string;
  toDate: string;
  note?: string;
  status: LendRequestStatus;
  /** the owner's answer («Hentes i garasjen etter kl. 17», 0104) */
  reply?: string;
  createdAt: string;
};
/** Days a thing is already lent out (0104): dates only, never who. */
export type LendBusy = { fromDate: string; toDate: string };
export type CategoryJobs = { categorySlug: string; jobs: number };
/** Whose avtale it is in a household's «Hvem kommer når» (0105). */
export type HouseholdWho = 'me' | 'partner' | 'both';
export type Household = {
  inHousehold: boolean;
  /** when the two became a household (0105) */
  since?: string;
  code?: { code: string; expiresAt: string };
  partner?: { id: string; name: string };
  listings: { id: string; title: string; status: string; createdAt: string; categorySlug?: string; imageUrl?: string }[];
  /** the coming avtaler of both adults (0105); before 0105 only the partner's, without `who` */
  agreements: {
    proposalId: string;
    title: string;
    scheduledAt?: string;
    scheduledText?: string;
    with: string;
    who?: HouseholdWho;
    categorySlug?: string;
  }[];
};
export type GuardianYouth = {
  id: string;
  /** the guardian_links row (0185): what «Slutte å følge» removes */
  linkId?: string;
  name: string;
  age?: number;
  agreements: { title: string; with: string; scheduledAt?: string; scheduledText?: string; place?: string }[];
  trip?: { startedAt: string; dueAt: string; checkedInAt?: string; alertedAt?: string };
};
