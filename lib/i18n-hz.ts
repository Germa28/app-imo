// Textes de la refonte éditoriale « Horizon » (déc. 2026), en français et en anglais.
// Séparés du grand dictionnaire (lib/i18n.ts) pour ne pas toucher aux textes métier existants.
import type { Lang } from "./i18n";

const fr = {
  // navigation
  navApartments: "Appartements", navResidences: "Résidences", navExperience: "L'expérience", navTrack: "Suivi de réservation", navTrackShort: "Ma réservation",
  navAccount: "Espace client", navMyAccount: "Mon compte", menu: "Menu", closeMenu: "Fermer le menu", currency: "Devise", language: "Langue",
  mainNav: "Navigation principale",
  // couverture
  heroPlace: "Cotonou, Bénin",
  heroTitleA: "L'art de se sentir", heroTitleB: "chez soi,", heroTitleC: "ailleurs.",
  heroLead: "Des appartements meublés choisis un à un, au cœur des quartiers qui comptent. À la nuit ou au mois, réservés en quelques minutes, prêts à vivre dès votre arrivée.",
  heroIndex: (a: number, r: number) => `${a} appartement${a > 1 ? "s" : ""} · ${r} résidence${r > 1 ? "s" : ""}`,
  // recherche
  sWhere: "Quartier ou résidence", sAnywhere: "Toutes nos adresses", sStayType: "Type de séjour", sAnyStay: "Nuit ou mois",
  sOpen: "Rechercher un séjour", sOpenSub: "Dates, voyageurs, adresse", sGo: "Voir les disponibilités",
  roomsKicker: "Pièce par pièce", roomsTitle: "Entrez, regardez, installez-vous", roomsLead: "Salons, chambres, détails : les vraies photos de nos appartements, telles que vous les trouverez.", roomsCta: "Voir",
  fcTitle: "Votre prochain séjour commence ici", fcLead: "Choisissez vos dates, réservez en quelques minutes : les clés vous attendent.", fcGallery: "Explorer la galerie",
  manifestoKicker: "Notre façon de recevoir",
  manifesto: "Des adresses choisies pour leur lumière et leur calme. Vous posez vos valises et tout est déjà prêt. Il ne reste plus qu'à vous sentir chez vous.",
  // sections
  resKicker: "Les résidences", resTitle: "Chaque adresse, sa façon de vivre Cotonou",
  resDiscover: "Découvrir la résidence", resApts: (_n: number) => "Voir les appartements", resFrom: (p: string) => `dès ${p} la nuit`, resMonthOnly: "au mois",
  airport: (m: number) => `Aéroport à ${m} min`,
  colKicker: "La collection", colTitle: "Les appartements", colLead: "Chaque logement est présenté tel qu'il est : ses vraies photos, ses vrais tarifs, ses disponibilités du jour.",
  colAll: "Voir tout le catalogue",
  weekKicker: "Disponibilités", weekTitle: "Les sept prochains jours", weekLead: "En direct, logement par logement. Choisissez une date libre pour réserver.",
  stFree: "Libre", stBooked: "Réservé", stBlocked: "Indisponible", weekRow: (name: string) => `Disponibilités de ${name}`,
  svcKicker: "À la carte", svcTitle: "Ce qui vous attend en arrivant", svcLead: "Des services à ajouter en réservant, pour arriver l'esprit léger. Le prix affiché est le prix payé.",
  svcAll: (_n: number) => "Dans chaque appartement", svcSome: (_n: number, _t: number) => "Selon l'appartement",
  payTitle: "Règlement", payLead: "Les moyens acceptés aujourd'hui :", payOnline: "Paiement en ligne sécurisé (FedaPay)",
  revKicker: "Ils ont séjourné ici", revTitle: "La parole à nos hôtes", revLead: "Seuls les voyageurs ayant réellement séjourné peuvent laisser un avis.",
  revAvg: (n: number) => `${n} avis vérifié${n > 1 ? "s" : ""}`, revAbout: "à propos de",
  howKicker: "Réserver", howTitle: "Trois étapes, aucune surprise",
  how: [
    ["Choisissez votre logement et vos dates", "Les calendriers sont à jour en temps réel. Aucun compte n'est nécessaire."],
    ["Réservez et réglez votre séjour", "Mobile Money, paiement en ligne, virement ou à l'agence : vos dates sont bloquées le temps du règlement."],
    ["Recevez confirmation et informations d'arrivée", "Référence, reçu, adresse exacte, accès et Wi-Fi : tout arrive avant votre arrivée."],
  ] as [string, string][],
  // catalogue
  catTitle: "La collection", catLead: "Appartements meublés à Cotonou, à la nuit ou au mois. Tarifs en FCFA, disponibilités en direct.",
  catCount: (n: number) => `${n} logement${n > 1 ? "s" : ""}`, sortBy: "Trier", sortReco: "Notre sélection", sortPriceUp: "Prix croissant", sortPriceDown: "Prix décroissant", sortGuests: "Capacité", sortSurface: "Surface",
  activeFilters: "Filtres actifs", removeFilter: (l: string) => `Retirer le filtre ${l}`, emptyTitle: "Rien ne correspond, pour l'instant", emptyText: "Élargissez vos dates ou retirez un filtre. Nous avons parfois des disponibilités qui ne sont pas encore en ligne : écrivez-nous.",
  // carte
  perNight: "la nuit", perMonth: "le mois", guests: (n: number) => `${n} pers.`, rooms: (n: number) => `${n} ch.`, sqm: (n: number) => `${n} m²`, onlyMonthly: "Au mois uniquement",
  // résidence
  resPageApts: "Les appartements de la résidence", resPageGallery: "En images", resPageServices: "Services communs", resPageWhere: "Situation",
  resPageBook: "Disponibilités et réservation", resPageOther: "L'autre résidence", resNearby: "À proximité", resAddress: "Adresse",
  resCommonNote: "Présents dans tous les appartements de la résidence.",
  // fiche
  aptEssentials: "L'essentiel", aptConditions: "Conditions du séjour", aptPricing: "Tarification", aptOthers: "D'autres adresses de la collection",
  aptBook: "Réserver", aptFrom: "À partir de",
  // parcours de réservation
  bkSteps: ["Dates réservées", "Règlement", "Vérification", "Séjour confirmé"], bkProgress: "Avancement de la réservation",
  trackKicker: "Votre réservation", trackAside: "Votre référence figure dans le message reçu après la réservation, sur WhatsApp ou par e-mail.",
  // comptes clients
  auth: {
    asideTitle: "Tous vos séjours, au même endroit.", asideLead: "Facultatif : on peut réserver et suivre une réservation sans compte.",
    asideItems: ["Vos réservations et leurs dates", "Règlement sécurisé en un geste", "Fiches des appartements à télécharger"],
    showPw: "Afficher le mot de passe", hidePw: "Masquer le mot de passe",
    loginTitle: "Bon retour", loginSub: "Connectez-vous pour retrouver vos réservations.", id: "E-mail ou téléphone", idPh: "vous@exemple.com ou 01 XX XX XX XX",
    password: "Mot de passe", forgot: "Oublié ?", forgotWa: "Bonjour, j'ai oublié le mot de passe de mon compte client.", logging: "Connexion…", login: "Se connecter",
    noAccount: "Pas encore de compte ?", createAccount: "Créer un compte",
    signupTitle: "Créer votre compte", signupSubRef: (r: string) => `Votre réservation ${r} y sera ajoutée si vous utilisez le même numéro de téléphone.`, signupSub: "Gratuit, en moins d'une minute.",
    honeypot: "Ne pas remplir", fullName: "Nom complet", phone: "Téléphone (WhatsApp)", email: "E-mail", pwHint: "10 caractères minimum, avec des lettres et des chiffres.",
    creating: "Création…", create: "Créer mon compte", haveAccount: "Déjà un compte ?",
  },
  // pied de page
  footTag: "Collection d'appartements meublés à Cotonou.", footNav: "Explorer", footRes: "Résidences", footContact: "Contact", footLegal: "Informations",
  footSecure: "Règlement sécurisé", footRights: "Tous droits réservés.", footTop: "Haut de page",
};

type HZ = typeof fr;

const en: HZ = {
  navApartments: "Apartments", navResidences: "Residences", navExperience: "The experience", navTrack: "Track a booking", navTrackShort: "My booking",
  navAccount: "Guest space", navMyAccount: "My account", menu: "Menu", closeMenu: "Close menu", currency: "Currency", language: "Language",
  mainNav: "Main navigation",
  heroPlace: "Cotonou, Benin",
  heroTitleA: "The art of feeling", heroTitleB: "at home,", heroTitleC: "elsewhere.",
  heroLead: "Furnished apartments hand-picked in the neighbourhoods that matter. By the night or by the month, booked in minutes, ready to live in from the moment you arrive.",
  heroIndex: (a, r) => `${a} apartment${a > 1 ? "s" : ""} · ${r} residence${r > 1 ? "s" : ""}`,
  roomsKicker: "Room by room", roomsTitle: "Step in, look around, settle in", roomsLead: "Living rooms, bedrooms, details: real photos of our apartments, exactly as you will find them.", roomsCta: "View",
  fcTitle: "Your next stay starts here", fcLead: "Pick your dates and book in a few minutes: the keys are waiting for you.", fcGallery: "Explore the gallery",
  manifestoKicker: "How we welcome you",
  manifesto: "Addresses chosen for their light and their calm. You set down your bags and everything is already waiting. All that is left is to feel at home.",
  sWhere: "Area or residence", sAnywhere: "All our addresses", sStayType: "Type of stay", sAnyStay: "Night or month",
  sOpen: "Search for a stay", sOpenSub: "Dates, guests, address", sGo: "See availability",
  resKicker: "The residences", resTitle: "Each address, its own way to live Cotonou",
  resDiscover: "Discover the residence", resApts: (_n) => "See the apartments", resFrom: (p) => `from ${p} a night`, resMonthOnly: "monthly",
  airport: (m) => `Airport ${m} min away`,
  colKicker: "The collection", colTitle: "The apartments", colLead: "Each home is shown as it is: real photos, real rates, today's availability.",
  colAll: "See the full collection",
  weekKicker: "Availability", weekTitle: "The next seven days", weekLead: "Live, home by home. Pick a free date to book.",
  stFree: "Free", stBooked: "Booked", stBlocked: "Unavailable", weekRow: (name) => `Availability of ${name}`,
  svcKicker: "À la carte", svcTitle: "What awaits you on arrival", svcLead: "Extras to add when you book, so you arrive with nothing to worry about. The price shown is the price you pay.",
  svcAll: (_n) => "In every apartment", svcSome: (_n, _t) => "Depending on the apartment",
  payTitle: "Payment", payLead: "Accepted today:", payOnline: "Secure online payment (FedaPay)",
  revKicker: "They stayed here", revTitle: "In our guests' words", revLead: "Only guests who actually stayed can leave a review.",
  revAvg: (n) => `${n} verified review${n > 1 ? "s" : ""}`, revAbout: "about",
  howKicker: "Booking", howTitle: "Three steps, no surprises",
  how: [
    ["Choose your home and your dates", "Calendars are updated in real time. No account needed."],
    ["Book and settle your stay", "Mobile Money, online payment, bank transfer or at the office: your dates are held while you pay."],
    ["Receive confirmation and arrival details", "Reference, receipt, exact address, access and Wi-Fi: everything arrives before you do."],
  ],
  catTitle: "The collection", catLead: "Furnished apartments in Cotonou, by the night or by the month. Rates in FCFA, live availability.",
  catCount: (n) => `${n} home${n > 1 ? "s" : ""}`, sortBy: "Sort", sortReco: "Our selection", sortPriceUp: "Price, low to high", sortPriceDown: "Price, high to low", sortGuests: "Capacity", sortSurface: "Size",
  activeFilters: "Active filters", removeFilter: (l) => `Remove filter ${l}`, emptyTitle: "Nothing matches, for now", emptyText: "Widen your dates or remove a filter. We sometimes have availability that is not online yet: message us.",
  perNight: "a night", perMonth: "a month", guests: (n) => `${n} guest${n > 1 ? "s" : ""}`, rooms: (n) => `${n} bd`, sqm: (n) => `${n} m²`, onlyMonthly: "Monthly only",
  resPageApts: "Apartments in this residence", resPageGallery: "In pictures", resPageServices: "Shared services", resPageWhere: "Location",
  resPageBook: "Availability and booking", resPageOther: "The other residence", resNearby: "Nearby", resAddress: "Address",
  resCommonNote: "Available in every apartment of the residence.",
  aptEssentials: "Essentials", aptConditions: "Stay conditions", aptPricing: "Rates", aptOthers: "More addresses from the collection",
  aptBook: "Book", aptFrom: "From",
  bkSteps: ["Dates held", "Payment", "Verification", "Stay confirmed"], bkProgress: "Booking progress",
  trackKicker: "Your booking", trackAside: "Your reference is in the message you received after booking, on WhatsApp or by e-mail.",
  auth: {
    asideTitle: "All your stays, in one place.", asideLead: "Optional: you can book and track a booking without an account.",
    asideItems: ["Your bookings and their dates", "Secure payment in one step", "Downloadable apartment sheets"],
    showPw: "Show password", hidePw: "Hide password",
    loginTitle: "Welcome back", loginSub: "Sign in to find your bookings.", id: "E-mail or phone", idPh: "you@example.com or 01 XX XX XX XX",
    password: "Password", forgot: "Forgot?", forgotWa: "Hello, I forgot the password of my guest account.", logging: "Signing in…", login: "Sign in",
    noAccount: "No account yet?", createAccount: "Create an account",
    signupTitle: "Create your account", signupSubRef: (r) => `Your booking ${r} will be added if you use the same phone number.`, signupSub: "Free, in under a minute.",
    honeypot: "Do not fill in", fullName: "Full name", phone: "Phone (WhatsApp)", email: "E-mail", pwHint: "At least 10 characters, with letters and numbers.",
    creating: "Creating…", create: "Create my account", haveAccount: "Already have an account?",
  },
  footTag: "A collection of furnished apartments in Cotonou.", footNav: "Explore", footRes: "Residences", footContact: "Contact", footLegal: "Information",
  footSecure: "Secure payment", footRights: "All rights reserved.", footTop: "Back to top",
};

export const HZ_DICT: Record<Lang, HZ> = { fr, en };
export const hz = (lang: Lang) => HZ_DICT[lang];
