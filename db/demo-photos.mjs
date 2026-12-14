// Vraies photos de la démonstration (db/demo-media/vrai), par appartement.
// [fichier, pièce, légende, mise en vitrine sur l'accueil]
export const DEMO_PHOTOS = {
  "f3-belvedere-301": [
    ["nuit-salon-1", "salon", "Le séjour, lumières du soir", true],
    ["nuit-salon-3", "salon", "Le coin télé", false],
    ["nuit-salon-2", "salon", "Le séjour", false],
    ["nuit-chambre-1", "chambre", "La chambre principale", false],
    ["nuit-detail", "details", "Bronze au mur du séjour", false],
    ["nuit-cuisine", "cuisine", "Le service à café", false],
    ["nuit-douche", "sdb", "La douche à l'italienne", false],
  ],
  "f2-belvedere-402": [
    ["rose-salon-1", "salon", "Le salon et son grand miroir", true],
    ["rose-salon-2", "salon", "Le salon", false],
    ["rose-chambre", "chambre", "La chambre", false],
  ],
  "f2-cocotiers-a203": [
    ["emeraude-salon", "salon", "Le salon émeraude", true],
    ["emeraude-table", "salon", "Le coin repas", false],
    ["emeraude-chambre", "chambre", "La chambre", false],
  ],
  "studio-cocotiers-a101": [
    ["ardoise-salon", "salon", "Le séjour", true],
    ["ardoise-tv", "salon", "Le mur télé", false],
    ["ardoise-chambre", "chambre", "Le lit", false],
  ],
};
export const demoUrl = (f) => `/uploads/demo/vrai/${f}.jpg`;
