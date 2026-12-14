// Site public en français et en anglais (diaspora, expatriés, voyageurs d'affaires).
// Les montants restent en FCFA ; l'euro est affiché à titre indicatif (parité fixe 1 € = 655,957 FCFA).
import { parseISO } from "./dates";

export type Lang = "fr" | "en";
export const LANGS: Lang[] = ["fr", "en"];
export const EUR_RATE = 655.957;

export type Prefs = { lang: Lang; eur: boolean };

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function fmtDate(d: string, lang: Lang, opts: { day?: boolean; year?: boolean } = {}): string {
  const x = parseISO(d);
  const year = opts.year === false ? "" : ` ${x.getUTCFullYear()}`;
  if (lang === "en") return `${opts.day ? `${DAYS[x.getUTCDay()]}, ` : ""}${MONTHS[x.getUTCMonth()]} ${x.getUTCDate()}${year ? `,${year}` : ""}`;
  return `${opts.day ? `${JOURS[x.getUTCDay()]} ` : ""}${x.getUTCDate()} ${MOIS[x.getUTCMonth()]}${year}`;
}

export function monthTitle(y: number, m: number, lang: Lang): string {
  if (lang === "en") return `${MONTHS[m]} ${y}`;
  return `${MOIS[m].charAt(0).toUpperCase()}${MOIS[m].slice(1)} ${y}`;
}

export const DOW_SHORT: Record<Lang, string[]> = { fr: ["L", "M", "M", "J", "V", "S", "D"], en: ["M", "T", "W", "T", "F", "S", "S"] };

const nb = (n: number, lang: Lang) => n.toLocaleString(lang === "en" ? "en-US" : "fr-FR").replace(/ /g, " ");

export function fcfaL(n: number | null | undefined, lang: Lang): string {
  if (n === null || n === undefined) return "—";
  return `${nb(n, lang)} FCFA`;
}

export function eurOf(n: number, lang: Lang): string {
  const e = Math.round(n / EUR_RATE);
  return lang === "en" ? `≈ €${nb(e, lang)}` : `≈ ${nb(e, lang)} €`;
}

/** « 25 000 FCFA » ou « 25 000 FCFA (≈ 38 €) » selon la préférence. */
export function moneyL(n: number | null | undefined, p: Prefs): string {
  if (n === null || n === undefined) return "—";
  return p.eur ? `${fcfaL(n, p.lang)} (${eurOf(n, p.lang)})` : fcfaL(n, p.lang);
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

// ---------- Dictionnaire ----------

const fr = {
  panelsTitle: "Choisissez votre ambiance",
  panelsLead: "Chaque appartement a sa lumière et son caractère. Survolez-les, ouvrez celui qui vous ressemble.",
  discover: "Découvrir",
  tourTitle: "Entrez, c'est ouvert",
  tourLead: "Faites le tour d'un de nos appartements avant de poser vos valises.",
  tourCta: "Voir cet appartement",
  tourRoom: { salon: "Un séjour où l'on a envie de rester : canapés profonds, lumière douce le soir, télévision et Wi-Fi.", chambre: "Un grand lit, des draps frais, la climatisation et le calme pour bien dormir.", cuisine: "Tout ce qu'il faut pour un café le matin ou un vrai repas.", sdb: "De l'eau chaude, des serviettes propres, une douche généreuse.", details: "Des objets choisis un par un, pour qu'on se sente ailleurs qu'à l'hôtel.", residence: "Une résidence gardée jour et nuit.", autre: "Chaque recoin pensé pour votre séjour." } as Record<string, string>,
  // en-tête et pied de page
  navApartments: "Appartements", navHow: "Comment ça marche", navTrack: "Suivre ma réservation", navAccount: "Espace client", navMyAccount: "Mon compte",
  writeWa: "Nous écrire sur WhatsApp", footTrack: "Suivre ma réservation", footAccount: "Espace client", footStay: "Votre séjour", footReach: "Nous joindre", footApts: "Nos appartements", footRights: "Tous droits réservés.", footTop: "Haut de page", footPlace: "Appartements meublés à Cotonou",
  langLabel: "Langue", showEur: "Afficher aussi en euros", hideEur: "Masquer les euros",
  // accueil
  freeTonightN: (n: number) => `${n} appartement${n > 1 ? "s" : ""} libre${n > 1 ? "s" : ""} ce soir`, bookAnytime: "Réservation en ligne, 24 h/24",
  heroDefault: "Votre appartement à Cotonou, à la nuit ou au mois",
  heroLead1: "Voyez tout de suite ce qui est libre, réservez en une minute", heroLead2: "sans créer de compte", heroLead3: ", en toute sérénité.",
  sQuarter: "Quartier", sAllQuarters: "Tous les quartiers", sGuests: "Voyageurs", sAll: "Tous", sStay: "Séjour", sNight: "À la nuit", sMonth: "Au mois", sSearch: "Rechercher",
  chipTonight: "Libre ce soir", chipWeekend: "Ce week-end", chipMonth: "Au mois", chipFamily: "En famille (4+)", quickSearch: "Recherches rapides", coverApts: (n: number): string => `${n} appartement${n > 1 ? "s" : ""} meublé${n > 1 ? "s" : ""}`, coverRes: (n: number): string => `${n} résidence${n > 1 ? "s" : ""}`, spreadCta: (n: number): string => `Voir ${n > 1 ? `les ${n} appartements` : "l'appartement"}`, fromN: (p: string): string => `à partir de ${p} la nuit`, totalFor: (n: number): string => `Total pour ${n} nuit${n > 1 ? "s" : ""}`, totalMonths: (n: number): string => `À payer pour ${n} mois`, livingIn: (q: string): string => `Vivre à ${q}`, airportMin: (m: number): string => `Aéroport à ${m} min en voiture`, walkMin: (m: number): string => `${m} min à pied`, driveMin: (m: number): string => `${m} min en voiture`, galleryAll: "Tout voir", videoTour: "Visite en vidéo", photosN: (n: number): string => `${n} photo${n > 1 ? "s" : ""}`, closeG: "Fermer", prevG: "Photo précédente", nextG: "Photo suivante", magTitle: "Des appartements où l'on se sent chez soi", magLead: "Choisis un par un, meublés avec soin, prêts à vivre. Réservez votre séjour en quelques instants, nous nous occupons du reste.", addToStay: "Ajoutez à votre séjour", addToStayLead: "Facultatif, payé avec la réservation.", svcNotice: (h: number): string => `À demander au moins ${h} h avant l'arrivée`, svcTotal: "Services", svcAdded: (n: number): string => `${n} service${n > 1 ? "s" : ""} ajouté${n > 1 ? "s" : ""}`, proofApts: (n: number): string => n > 1 ? "appartements meublés" : "appartement meublé", proofRes: (n: number): string => n > 1 ? "résidences à Cotonou" : "résidence à Cotonou", proofRating: "note des voyageurs", proofHold: (h: number) => `pour payer, dates bloquées pour vous`, proofHoldV: (h: number) => `${h} h`,
  bentoTitle: "Tout est prévu pour votre séjour", bentoLead: "Ce que vous trouvez en arrivant, vérifié appartement par appartement.", bentoAll: "dans tous nos appartements", bentoSome: (n: number, t: number) => `dans ${n} appartements sur ${t}`, bentoGuideT: "Arrivée sans stress", bentoGuideB: "Adresse exacte, accès, clés et code Wi-Fi : votre guide arrive 2 jours avant, sur WhatsApp et dans votre espace.", bentoPayT: "Payez comme vous voulez", bentoPayB: "MTN, Moov, Celtiis, virement ou à l'agence.",
  revTitle: "Ils ont séjourné chez nous", revLead: "Avis vérifiés : seuls les clients ayant séjourné peuvent laisser une note.", revOn: "à propos de", fType: "Type", fPlace: "Résidence", fStay: "Durée", fAny: "Tous", fReset: "Effacer les filtres", byResidence: "Choisir par résidence", allResidences: "Toutes les résidences",
  trust1: "Aucun compte nécessaire", trust1b: "Réservez et payez directement.", trust2: "Un lien de suivi", trust2b: "Votre réservation toujours à portée.",
  trust3: "Règlement sécurisé", trust3b: "Mobile Money, virement ou à l'agence, comme vous préférez.",
  nAvailable: (n: number) => `${n} appartement${n > 1 ? "s" : ""} disponible${n > 1 ? "s" : ""}`, allApartments: "Tous nos appartements",
  guestsN: (n: number) => `${n} voyageur${n > 1 ? "s" : ""}`, clear: "Effacer",
  legendStrips: "Sous chaque appartement, les 7 prochains jours :", legendFree: "libre", legendBusy: "réservé",
  noMatch: "Aucun appartement ne correspond", noMatchB: "Essayez d'autres dates, ou écrivez-nous : nous avons parfois des disponibilités qui ne sont pas encore en ligne.", seeAll: "Voir tous les appartements",
  comingSoon: "Nos appartements arrivent bientôt", comingSoonB: "Écrivez-nous sur WhatsApp pour connaître les premières disponibilités.", ourResidences: "Nos résidences", mapHint: "Cliquez sur un repère pour voir les appartements du quartier.", nApts: (n: number) => plural(n, "appartement", "appartements"), see: "Voir",
  howTitle: "Comment ça marche", how1: "Choisissez vos dates", how1b: "Le calendrier montre en direct ce qui est libre. Aucun compte à créer.",
  how2: "Confirmez votre séjour", how2b: "Vous recevez le numéro, le montant et la référence, avec un lien pour suivre votre réservation.",
  how3: "Recevez vos clés", how3b: "Dès le paiement vérifié, votre séjour est confirmé et nous organisons votre arrivée.",
  ctaTitle: "Un compte ? Seulement si vous le voulez", ctaText: "Il sert à retrouver tous vos séjours, vos reçus et vos rappels au même endroit. Pour réserver, il n'est pas nécessaire.",
  ctaTrack: "Suivre une réservation", ctaSignup: "Créer un compte", someApts: "Quelques appartements",
  // cartes
  perNight: "par nuit", perMonth: "par mois", alsoMonthly: "Aussi au mois :", pers: "pers.", bedroomsN: (n: number): string => (n > 1 ? "chambres" : "chambre"), bathN: "s. de bain",
  freeTonight: "Libre ce soir", availableNow: "Disponible", fullFor14: "Complet sur 14 jours", freeFrom: (d: string) => `Libre dès le ${d}`,
  today: "Aujourd'hui", freeWeek: (n: number): string => n === 7 ? "Libre toute la semaine" : n === 0 ? "Complet cette semaine" : `${n} nuit${n > 1 ? "s" : ""} libre${n > 1 ? "s" : ""} cette semaine`, freeNightsOf14: (n: number) => `${n} nuit${n > 1 ? "s" : ""} libre${n > 1 ? "s" : ""} sur 14`, nightLabel: "nuit",
  // calendrier
  calPrev: "Mois précédent", calNext: "Mois suivant", calFree: "Libre", calBooked: "Réservé", calSelection: "Votre sélection", alreadyBooked: "Déjà réservé",
  arrival: "Arrivée", departure: "Départ", choose: "Choisir", nights: "nuits", night: "nuit", validate: "Valider", close: "Fermer",
  // fiche appartement
  freeFromToday: "Libre dès aujourd'hui", nextFree: (d: string) => `Prochaine disponibilité : ${d}`, personsN: (n: number) => plural(n, "personne", "personnes"),
  reviewsN: (n: number) => plural(n, "avis", "avis"), surface: "Surface", bedrooms: "Chambres", bedroom: "Chambre", bathrooms: "Salles de bain", bathroom: "Salle de bain", maxGuests: "Personnes max.",
  theApartment: "L'appartement", amenities: "Équipements", rates: "Tarifs", rateNight: "Nuitée", minStay: "Séjour minimum", cleaningFeeShort: "Frais de ménage (court séjour)",
  rateMonth: "Loyer mensuel", depositLine: "Caution (remboursable, au mois et à l'année)", advanceMonths: "Mois payés d'avance à l'entrée",
  goodToKnow: "Bon à savoir", checkinFrom: (h: string) => `Arrivée à partir de ${h}`, checkoutBefore: (h: string) => `Départ avant ${h}`, downloadSheet: "Télécharger la fiche descriptive (PDF)",
  availability: "Disponibilités", availabilityHint: "Les dates barrées sont déjà réservées ou indisponibles. Choisissez les vôtres dans le module de réservation.",
  guestReviews: "Avis des voyageurs", noReviews: "Pas encore d'avis. Seuls les clients ayant séjourné ici peuvent en laisser un.", verifiedReviews: (n: number) => plural(n, "avis vérifié", "avis vérifiés"),
  cleanliness: "Propreté", location: "Emplacement", value: "Qualité-prix", replyFrom: (s: string) => `Réponse de ${s} :`,
  locationTitle: "Emplacement", approxLocation: "Emplacement approximatif. L'adresse exacte et l'itinéraire vous sont envoyés après la réservation.", askWa: "Poser une question sur WhatsApp",
  notBookable: "Cet appartement n'est pas réservable en ligne pour le moment.", contactUs: "Contactez-nous",
  // réservation (widget)
  bookOnline: "Réservation en ligne, règlement sécurisé : Mobile Money, virement ou à l'agence.", tabNight: "À la nuit", tabMonth: "Au mois / à l'année",
  moveIn: "Entrée", duration: "Durée", monthsN: (n: number) => `${n} mois`, nowPickDeparture: "Choisissez maintenant votre date de départ.",
  monthConflict: "L'appartement est déjà réservé sur une partie de cette période. Choisissez une autre date d'entrée ou une durée plus courte.",
  total: "Total", stayFromTo: (a: string, b: string) => `Séjour du ${a} au ${b}`, payToConfirm: "À payer pour confirmer",
  advanceN: (n: number, dep: boolean) => `${n} mois d'avance${dep ? " + caution" : ""}`, thenMonthly: (p: string, d: string) => `Ensuite ${p} chaque mois, à partir du ${d}.`,
  haveCode: "Vous avez un code promo ?", apply: "Appliquer", codeApplied: (c: string) => `Code ${c} appliqué`, remove: "retirer",
  bookDates: "Réserver ces dates", chooseDates: "Choisissez vos dates", fullName: "Nom complet", phoneWa: "Téléphone (WhatsApp)", people: "Personnes",
  email: "E-mail", optional: "(facultatif)", message: "Message", messagePh: "Heure d'arrivée, besoin particulier…",
  addedToAccount: "Cette réservation sera ajoutée à votre compte.", noAccountNeeded: "Aucun compte nécessaire : vous recevrez un lien pour suivre votre réservation.",
  saving: "Enregistrement…", continuePay: (p: string) => `Continuer vers le paiement · ${p}`, changeDates: "Modifier les dates",
  holdNote: "Les dates sont bloquées pour vous pendant le délai de paiement indiqué à l'étape suivante.", namePh: "Ex. Aïcha Dossou",
  // suivi
  trackTitle: "Suivre ma réservation", trackLead1: "Pas besoin de compte. Indiquez la référence reçue après la réservation (elle commence par", trackLead2: ") et le numéro de téléphone utilisé.",
  lostRef: "Référence perdue ?", writeUsWa: "Écrivez-nous sur WhatsApp", contactUsLower: "Contactez-nous", orCreate1: "Vous pouvez aussi", orCreate2: "créer un compte", orCreate3: "pour retrouver tous vos séjours au même endroit (facultatif).",
  reference: "Référence", phoneUsed: "Téléphone utilisé pour réserver", searching: "Recherche…", findBooking: "Retrouver ma réservation",
  // page réservation
  stPending: "Montant à payer pour confirmer", stProof: "Paiement signalé, en cours de vérification", stConfirmed: "Réservation confirmée", stExpired: "Délai de paiement dépassé",
  stCancelled: "Réservation annulée", stDone: "Séjour terminé", refShort: "Réf.", inNameOf: "Au nom de", payNow: "À payer maintenant", copyRef: "Copier la référence", copyAmount: "Copier le montant",
  confirmedTitle: "Votre séjour est confirmé.", confirmedText: (r: string) => `Nous vous contacterons avant votre arrivée pour la remise des clés. Gardez votre référence ${r}.`,
  yourDocuments: "Vos documents", arrivalGuide: "Guide d'arrivée", guideLater: (d: string) => `Le guide d'arrivée (adresse exacte, accès, Wi-Fi) apparaîtra ici le ${d}.`,
  wifiPassword: "Mot de passe :", accessKeys: "Accès et clés :", directions: "Itinéraire", fromH: (h: string) => `à partir de ${h}`, beforeH: (h: string) => `avant ${h}`,
  howWasStay: "Comment s'est passé votre séjour ?", reviewHelps: "Votre avis aide les prochains voyageurs.", giveReview: "Donner mon avis",
  inactive: "Cette réservation n'est plus active. Si vous avez déjà payé, contactez-nous avec votre référence.",
  stay: { COURT: "Courte durée", MOYEN: "Moyenne durée", LONG: "Longue durée" } as Record<string, string>,
  monthsWord: (n: number) => `${n} mois`, nightsWord: (n: number) => `${n} nuit${n > 1 ? "s" : ""}`,
  rent: "Loyer", perMonthShort: "/ mois", paidAtEntry: (n: number) => `${n} mois d'avance`, depositRefundable: "Caution (remboursable)", promoDiscount: "Remise (code promo)", cleaningFee: "Frais de ménage",
  holdUntil1: "Ces dates sont bloquées pour vous jusqu'au", holdUntil2: ". Sans paiement d'ici là, elles seront remises en vente.",
  onlineError: "Le paiement en ligne n'a pas pu démarrer. Réessayez ou utilisez un autre moyen ci-dessous.",
  onlineNotYet: "Nous n'avons pas encore reçu la confirmation de votre paiement en ligne. Si vous avez payé, elle arrivera dans quelques minutes : actualisez cette page.",
  payOnlineTitle: "Payer en ligne maintenant", payOnlineText: "MTN MoMo, Moov Money ou carte bancaire, via la page sécurisée de FedaPay. Votre réservation est confirmée automatiquement.",
  payOnlineBtn: (p: string) => `Payer ${p} en ligne`, orTransfer: "ou payez par transfert ci-dessous", newDates: "Choisir de nouvelles dates",
  inYourAccount: "Cette réservation est dans votre espace client.", linkedAccount: "Cette réservation est rattachée à un compte client.",
  addToAccountText: "Ajoutez cette réservation à votre compte pour la retrouver facilement.", addToAccount: "Ajouter à mon compte",
  createAccountText: "Créez votre compte pour suivre cette réservation et les suivantes.", createMyAccount: "Créer mon compte",
  keepLink: "Gardez ce lien : il vous permet de revenir à votre réservation à tout moment.",
  spaceReadyTitle: "Votre espace client est prêt", spaceReadyText: "Reçus, rappels et guide d'arrivée (accès, Wi-Fi) au même endroit. Confirmez avec le téléphone utilisé pour réserver, puis choisissez votre mot de passe.",
  activateSpace: "Activer mon espace", phoneUsedShort: "Téléphone de la réservation",
  waBooking: (r: string, a: string, d1: string, d2: string, m: string) => `Bonjour, voici ma réservation ${r} pour « ${a} » du ${d1} au ${d2}. Montant : ${m}.`,
  // paiement
  howToPay: "Comment payer", howToPayLead1: "Choisissez votre moyen de paiement. Indiquez la référence", howToPayLead2: "dans le motif quand c'est possible.",
  copy: "Copier", copied: "Copié ✓", copyNumber: "Copier le numéro", inName: (n: string) => `Au nom de ${n}`,
  mm1: (a: string, l: string) => `Envoyez exactement ${a} au numéro ${l} ci-dessus.`, mm2: "Notez l'ID de la transaction reçu par SMS.", mm3: "Saisissez-le ci-dessous et validez : nous confirmons votre réservation.",
  vir1: (a: string, r: string) => `Faites un virement de ${a} avec la référence ${r} dans le libellé.`, vir2: "Saisissez la référence du virement ci-dessous.",
  cash1: (a: string, r: string) => `Présentez-vous à l'agence avec ${a} et la référence ${r}.`, cash2: "Validez ci-dessous pour nous prévenir de votre passage.",
  other1: (a: string) => `Payez ${a} puis indiquez la référence du paiement ci-dessous.`,
  iPaid: "J'ai payé", transferRef: "Référence du virement", txId: "ID de la transaction", inSms: (l: string) => `Il figure dans le SMS de confirmation de ${l}.`,
  sending: "Envoi…", cashBtn: "Je passe payer à l'agence", confirmPay: "Valider mon paiement", orWa: "Ou envoyer la capture sur WhatsApp",
  proofThanks: "Merci, votre paiement a bien été signalé.", proofThanksB: "Nous le vérifions et confirmons votre réservation au plus vite, par téléphone ou WhatsApp.", sendCaptureWa: "Envoyer la capture du paiement sur WhatsApp",
  // avis
  yourStayAt: (a: string) => `Votre séjour à ${a}`, fromTo: (a: string, b: string) => `Du ${a} au ${b}`, alreadyReviewed: "Vous avez déjà donné votre avis pour ce séjour. Merci !",
  overall: "Votre note globale", comment: "Votre commentaire", commentPh: "Ce qui vous a plu, ce qui pourrait être amélioré…", shownName: "Nom affiché",
  privacyNote: "Votre téléphone et votre nom complet ne sont jamais publiés.", publish: "Publier mon avis", thanksReview: "Merci pour votre avis !", reviewPublished: "Il est publié sur la page de l'appartement.", seePage: "Voir la page",
  starWords: ["", "Décevant", "Moyen", "Bien", "Très bien", "Excellent"],
};

type Dict = typeof fr;

const en: Dict = {
  panelsTitle: "Pick your mood",
  panelsLead: "Each apartment has its own light and character. Hover over them and open the one that suits you.",
  discover: "Discover",
  tourTitle: "Come in, the door is open",
  tourLead: "Take a tour of one of our apartments before you unpack.",
  tourCta: "See this apartment",
  tourRoom: { salon: "A living room you will want to stay in: deep sofas, soft evening light, TV and Wi-Fi.", chambre: "A large bed, fresh sheets, air conditioning and quiet nights.", cuisine: "Everything you need for a morning coffee or a proper meal.", sdb: "Hot water, clean towels and a generous shower.", details: "Pieces chosen one by one, so it never feels like a hotel.", residence: "A building guarded day and night.", autre: "Every corner designed for your stay." } as Record<string, string>,
  navApartments: "Apartments", navHow: "How it works", navTrack: "Track my booking", navAccount: "My space", navMyAccount: "My account",
  writeWa: "Message us on WhatsApp", footTrack: "Track my booking", footAccount: "Customer space", footStay: "Your stay", footReach: "Get in touch", footApts: "Our apartments", footRights: "All rights reserved.", footTop: "Back to top", footPlace: "Furnished apartments in Cotonou",
  langLabel: "Language", showEur: "Also show euros", hideEur: "Hide euros",
  freeTonightN: (n) => `${n} apartment${n > 1 ? "s" : ""} free tonight`, bookAnytime: "Book online, 24/7",
  heroDefault: "Your furnished apartment in Cotonou, by the night or by the month",
  heroLead1: "See what's free right now and book in one minute", heroLead2: "without creating an account", heroLead3: ", with complete peace of mind.",
  sQuarter: "Area", sAllQuarters: "All areas", sGuests: "Guests", sAll: "Any", sStay: "Stay", sNight: "Nightly", sMonth: "Monthly", sSearch: "Search",
  chipTonight: "Free tonight", chipWeekend: "This weekend", chipMonth: "Monthly", chipFamily: "Families (4+)", quickSearch: "Quick searches", coverApts: (n: number): string => `${n} furnished apartment${n > 1 ? "s" : ""}`, coverRes: (n: number): string => `${n} residence${n > 1 ? "s" : ""}`, spreadCta: (n: number): string => `See ${n > 1 ? `the ${n} apartments` : "the apartment"}`, fromN: (p: string): string => `from ${p} a night`, totalFor: (n: number): string => `Total for ${n} night${n > 1 ? "s" : ""}`, totalMonths: (n: number): string => `To pay for ${n} month${n > 1 ? "s" : ""}`, livingIn: (q: string): string => `Living in ${q}`, airportMin: (m: number): string => `Airport ${m} min by car`, walkMin: (m: number): string => `${m} min walk`, driveMin: (m: number): string => `${m} min drive`, galleryAll: "All", videoTour: "Video tour", photosN: (n: number): string => `${n} photo${n > 1 ? "s" : ""}`, closeG: "Close", prevG: "Previous photo", nextG: "Next photo", magTitle: "Apartments that feel like home", magLead: "Hand-picked, carefully furnished, ready to live in. Reserve your stay in moments, we take care of the rest.", addToStay: "Add to your stay", addToStayLead: "Optional, paid with the booking.", svcNotice: (h: number): string => `Must be requested at least ${h} h before arrival`, svcTotal: "Services", svcAdded: (n: number): string => `${n} service${n > 1 ? "s" : ""} added`, proofApts: (n: number) => n > 1 ? "furnished apartments" : "furnished apartment", proofRes: (n: number) => n > 1 ? "residences in Cotonou" : "residence in Cotonou", proofRating: "guest rating", proofHold: (h: number) => `to pay, dates held for you`, proofHoldV: (h: number) => `${h} h`,
  bentoTitle: "Everything is ready for your stay", bentoLead: "What you find when you arrive, checked apartment by apartment.", bentoAll: "in all our apartments", bentoSome: (n: number, t: number) => `in ${n} of ${t} apartments`, bentoGuideT: "Stress-free arrival", bentoGuideB: "Exact address, access, keys and Wi-Fi code: your guide arrives 2 days before, on WhatsApp and in your space.", bentoPayT: "Pay your way", bentoPayB: "MTN, Moov, Celtiis, bank transfer or at the office.",
  revTitle: "They stayed with us", revLead: "Verified reviews: only guests who stayed can leave a rating.", revOn: "about", fType: "Type", fPlace: "Residence", fStay: "Stay", fAny: "All", fReset: "Clear filters", byResidence: "Browse by residence", allResidences: "All residences",
  trust1: "No account needed", trust1b: "Book and pay directly.", trust2: "A tracking link", trust2b: "Your booking always at hand.",
  trust3: "Secure payment", trust3b: "Mobile Money, bank transfer or at our office, as you prefer.",
  nAvailable: (n) => `${n} apartment${n > 1 ? "s" : ""} available`, allApartments: "All our apartments",
  guestsN: (n) => `${n} guest${n > 1 ? "s" : ""}`, clear: "Clear",
  legendStrips: "Under each apartment, the next 7 days:", legendFree: "free", legendBusy: "booked",
  noMatch: "No apartment matches", noMatchB: "Try other dates, or message us: we sometimes have availability that isn't online yet.", seeAll: "See all apartments",
  comingSoon: "Our apartments are coming soon", comingSoonB: "Message us on WhatsApp to hear about the first availabilities.", ourResidences: "Our residences", mapHint: "Click a pin to see the apartments in that area.", nApts: (n) => `${n} apartment${n > 1 ? "s" : ""}`, see: "View",
  howTitle: "How it works", how1: "Pick your dates", how1b: "The calendar shows live availability. No account to create.",
  how2: "Secure your stay", how2b: "You get the number, the amount and a reference, plus a link to track your booking.",
  how3: "Get your keys", how3b: "As soon as payment is verified, your stay is confirmed and we arrange your arrival.",
  ctaTitle: "An account? Only if you want one", ctaText: "It keeps all your stays, receipts and reminders in one place. You don't need one to book.",
  ctaTrack: "Track a booking", ctaSignup: "Create an account", someApts: "A few apartments",
  perNight: "per night", perMonth: "per month", alsoMonthly: "Also monthly:", pers: "guests", bedroomsN: (n) => (n > 1 ? "bedrooms" : "bedroom"), bathN: "bath",
  freeTonight: "Free tonight", availableNow: "Available", fullFor14: "Fully booked for 14 days", freeFrom: (d) => `Free from ${d}`,
  today: "Today", freeWeek: (n: number): string => n === 7 ? "Free all week" : n === 0 ? "Full this week" : `${n} free night${n > 1 ? "s" : ""} this week`, freeNightsOf14: (n) => `${n} free night${n > 1 ? "s" : ""} out of 14`, nightLabel: "night",
  calPrev: "Previous month", calNext: "Next month", calFree: "Free", calBooked: "Booked", calSelection: "Your selection", alreadyBooked: "Already booked",
  arrival: "Check-in", departure: "Check-out", choose: "Choose", nights: "nights", night: "night", validate: "Done", close: "Close",
  freeFromToday: "Free from today", nextFree: (d) => `Next availability: ${d}`, personsN: (n) => `${n} guest${n > 1 ? "s" : ""}`,
  reviewsN: (n) => `${n} review${n > 1 ? "s" : ""}`, surface: "Size", bedrooms: "Bedrooms", bedroom: "Bedroom", bathrooms: "Bathrooms", bathroom: "Bathroom", maxGuests: "Max. guests",
  theApartment: "The apartment", amenities: "Amenities", rates: "Rates", rateNight: "Per night", minStay: "Minimum stay", cleaningFeeShort: "Cleaning fee (short stays)",
  rateMonth: "Monthly rent", depositLine: "Security deposit (refundable, monthly stays)", advanceMonths: "Months paid in advance at move-in",
  goodToKnow: "Good to know", checkinFrom: (h) => `Check-in from ${h}`, checkoutBefore: (h) => `Check-out before ${h}`, downloadSheet: "Download the fact sheet (PDF)",
  availability: "Availability", availabilityHint: "Crossed-out dates are already booked or unavailable. Pick yours in the booking panel.",
  guestReviews: "Guest reviews", noReviews: "No reviews yet. Only guests who have stayed here can leave one.", verifiedReviews: (n) => `${n} verified review${n > 1 ? "s" : ""}`,
  cleanliness: "Cleanliness", location: "Location", value: "Value", replyFrom: (s) => `Reply from ${s}:`,
  locationTitle: "Location", approxLocation: "Approximate location. The exact address and directions are sent after booking.", askWa: "Ask a question on WhatsApp",
  notBookable: "This apartment can't be booked online at the moment.", contactUs: "Contact us",
  bookOnline: "Book online with secure payment: Mobile Money, bank transfer or at our office.", tabNight: "Nightly", tabMonth: "Monthly / yearly",
  moveIn: "Move-in", duration: "Duration", monthsN: (n) => `${n} month${n > 1 ? "s" : ""}`, nowPickDeparture: "Now choose your check-out date.",
  monthConflict: "The apartment is already booked for part of this period. Choose another move-in date or a shorter duration.",
  total: "Total", stayFromTo: (a, b) => `Stay from ${a} to ${b}`, payToConfirm: "To pay to confirm",
  advanceN: (n, dep) => `${n} month${n > 1 ? "s" : ""} in advance${dep ? " + deposit" : ""}`, thenMonthly: (p, d) => `Then ${p} each month, from ${d}.`,
  haveCode: "Have a promo code?", apply: "Apply", codeApplied: (c) => `Code ${c} applied`, remove: "remove",
  bookDates: "Book these dates", chooseDates: "Choose your dates", fullName: "Full name", phoneWa: "Phone (WhatsApp)", people: "Guests",
  email: "Email", optional: "(optional)", message: "Message", messagePh: "Arrival time, special requests…",
  addedToAccount: "This booking will be added to your account.", noAccountNeeded: "No account needed: you'll get a link to track your booking.",
  saving: "Saving…", continuePay: (p) => `Continue to payment · ${p}`, changeDates: "Change dates",
  holdNote: "The dates are held for you during the payment window shown on the next step.", namePh: "e.g. Aïcha Dossou",
  trackTitle: "Track my booking", trackLead1: "No account needed. Enter the reference you received after booking (it starts with", trackLead2: ") and the phone number you used.",
  lostRef: "Lost your reference?", writeUsWa: "Message us on WhatsApp", contactUsLower: "Contact us", orCreate1: "You can also", orCreate2: "create an account", orCreate3: "to keep all your stays in one place (optional).",
  reference: "Reference", phoneUsed: "Phone number used to book", searching: "Searching…", findBooking: "Find my booking",
  stPending: "Amount to pay to confirm", stProof: "Payment reported, being verified", stConfirmed: "Booking confirmed", stExpired: "Payment window expired",
  stCancelled: "Booking cancelled", stDone: "Stay completed", refShort: "Ref.", inNameOf: "Booked by", payNow: "To pay now", copyRef: "Copy reference", copyAmount: "Copy amount",
  confirmedTitle: "Your stay is confirmed.", confirmedText: (r) => `We'll contact you before your arrival to hand over the keys. Keep your reference ${r}.`,
  yourDocuments: "Your documents", arrivalGuide: "Arrival guide", guideLater: (d) => `Your arrival guide (exact address, access, Wi-Fi) will appear here on ${d}.`,
  wifiPassword: "Password:", accessKeys: "Access and keys:", directions: "Directions", fromH: (h) => `from ${h}`, beforeH: (h) => `before ${h}`,
  howWasStay: "How was your stay?", reviewHelps: "Your review helps future guests.", giveReview: "Leave a review",
  inactive: "This booking is no longer active. If you have already paid, contact us with your reference.",
  stay: { COURT: "Short stay", MOYEN: "Medium stay", LONG: "Long stay" },
  monthsWord: (n) => `${n} month${n > 1 ? "s" : ""}`, nightsWord: (n) => `${n} night${n > 1 ? "s" : ""}`,
  rent: "Rent", perMonthShort: "/ month", paidAtEntry: (n) => `${n} month${n > 1 ? "s" : ""} in advance`, depositRefundable: "Security deposit (refundable)", promoDiscount: "Discount (promo code)", cleaningFee: "Cleaning fee",
  holdUntil1: "These dates are held for you until", holdUntil2: ". Without payment by then, they'll be released.",
  onlineError: "Online payment couldn't start. Try again or use another method below.",
  onlineNotYet: "We haven't received confirmation of your online payment yet. If you've paid, it will arrive within a few minutes: refresh this page.",
  payOnlineTitle: "Pay online now", payOnlineText: "MTN MoMo, Moov Money or bank card, through FedaPay's secure page. Your booking is confirmed automatically.",
  payOnlineBtn: (p) => `Pay ${p} online`, orTransfer: "or pay by transfer below", newDates: "Choose new dates",
  inYourAccount: "This booking is in your customer space.", linkedAccount: "This booking is linked to a customer account.",
  addToAccountText: "Add this booking to your account to find it easily.", addToAccount: "Add to my account",
  createAccountText: "Create your account to track this booking and future ones.", createMyAccount: "Create my account",
  keepLink: "Keep this link: it lets you come back to your booking at any time.",
  spaceReadyTitle: "Your customer space is ready", spaceReadyText: "Receipts, reminders and your arrival guide (access, Wi-Fi) in one place. Confirm with the phone number used to book, then choose your password.",
  activateSpace: "Activate my space", phoneUsedShort: "Phone used to book",
  waBooking: (r, a, d1, d2, m) => `Hello, here is my booking ${r} for "${a}" from ${d1} to ${d2}. Amount: ${m}.`,
  howToPay: "How to pay", howToPayLead1: "Choose your payment method. Put the reference", howToPayLead2: "in the payment note when possible.",
  copy: "Copy", copied: "Copied ✓", copyNumber: "Copy number", inName: (n) => `Account name: ${n}`,
  mm1: (a, l) => `Send exactly ${a} to the ${l} number above.`, mm2: "Note the transaction ID you receive by SMS.", mm3: "Enter it below and submit: we'll confirm your booking.",
  vir1: (a, r) => `Make a transfer of ${a} with the reference ${r} in the description.`, vir2: "Enter the transfer reference below.",
  cash1: (a, r) => `Come to our office with ${a} and the reference ${r}.`, cash2: "Submit below to let us know you're coming.",
  other1: (a) => `Pay ${a}, then enter the payment reference below.`,
  iPaid: "I have paid", transferRef: "Transfer reference", txId: "Transaction ID", inSms: (l) => `It's in the ${l} confirmation SMS.`,
  sending: "Sending…", cashBtn: "I'll pay at the office", confirmPay: "Submit my payment", orWa: "Or send the screenshot on WhatsApp",
  proofThanks: "Thank you, your payment has been reported.", proofThanksB: "We're checking it and will confirm your booking shortly by phone or WhatsApp.", sendCaptureWa: "Send the payment screenshot on WhatsApp",
  yourStayAt: (a) => `Your stay at ${a}`, fromTo: (a, b) => `From ${a} to ${b}`, alreadyReviewed: "You've already reviewed this stay. Thank you!",
  overall: "Your overall rating", comment: "Your comment", commentPh: "What you liked, what could be better…", shownName: "Display name",
  privacyNote: "Your phone number and full name are never published.", publish: "Publish my review", thanksReview: "Thank you for your review!", reviewPublished: "It's now published on the apartment page.", seePage: "View page",
  starWords: ["", "Disappointing", "Average", "Good", "Very good", "Excellent"],
};

export const DICT: Record<Lang, Dict> = { fr, en };
export type T = Dict;

// Équipements courants traduits (le reste du contenu saisi reste en français s'il n'a pas de version anglaise)
const AMENITIES_EN: Record<string, string> = {
  "climatisation": "Air conditioning", "wi-fi": "Wi-Fi", "wifi": "Wi-Fi", "wi-fi fibre": "Fibre Wi-Fi", "groupe électrogène": "Backup generator", "forage": "Borehole water",
  "parking": "Parking", "parking sécurisé": "Secure parking", "gardien": "Security guard", "gardiennage 24h/24": "24/7 security", "cuisine équipée": "Equipped kitchen",
  "télévision": "TV", "tv": "TV", "canal+": "Canal+ TV", "machine à laver": "Washing machine", "lave-linge": "Washing machine", "eau chaude": "Hot water", "balcon": "Balcony",
  "terrasse": "Terrace", "piscine": "Swimming pool", "ascenseur": "Lift", "ventilateur": "Fan", "réfrigérateur": "Fridge", "micro-ondes": "Microwave",
  "linge de maison fourni": "Linen provided", "ménage hebdomadaire": "Weekly cleaning", "bureau": "Desk", "jardin": "Garden", "non-fumeur": "Non-smoking",
  "pas de fête": "No parties", "animaux sur demande": "Pets on request", "fer à repasser": "Iron", "sèche-cheveux": "Hair dryer",
};
export function amenityL(label: string, lang: Lang): string {
  if (lang === "fr") return label;
  return AMENITIES_EN[label.trim().toLowerCase()] ?? label;
}
