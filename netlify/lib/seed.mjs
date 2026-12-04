// Incidents de départ du journal de bord (utilisés tant que rien n'est enregistré).
// Les heures sont en UTC, en temps de mission.
export const SEED = [
  {
    id: 'INC-004',
    title: 'Surchauffe du propulseur ionique n°3',
    nature: 'Propulsion',
    severity: 'haute',
    status: 'en_cours',
    detectedAt: '2079-03-12T14:02:00.000Z',
    resolvedAt: null,
    description:
      "Une alarme thermique s'est déclenchée sur le propulseur n°3, qui a été mis à l'arrêt par sécurité. L'équipage n'est pas en danger et l'orbite reste stable grâce aux trois autres propulseurs.",
    resolution:
      'Diagnostic en cours par Spc. T. Wong, ingénieure de bord. Prochaine mise à jour prévue dans 2 heures.',
    history: [
      { at: '2079-03-12T14:02:00.000Z', status: 'detecte', note: 'Alarme thermique. Arrêt automatique du propulseur n°3.' },
      { at: '2079-03-12T14:20:00.000Z', status: 'en_cours', note: 'Équipage en sécurité. Orbite stable sur 3 propulseurs. Diagnostic lancé.' },
    ],
  },
  {
    id: 'INC-003',
    title: "Légère dérive de l'orbite",
    nature: 'Navigation',
    severity: 'faible',
    status: 'resolu',
    detectedAt: '2079-03-12T11:30:00.000Z',
    resolvedAt: '2079-03-12T11:48:00.000Z',
    description: "L'Odyssey IV s'est éloigné de 300 mètres de l'orbite prévue, à cause de l'attraction irrégulière de Kepler-452c.",
    resolution: 'Lt. A. Laurent a effectué une courte poussée de correction. Trajectoire de nouveau nominale.',
    history: [
      { at: '2079-03-12T11:30:00.000Z', status: 'detecte', note: 'Écart de 300 m détecté par la navigation.' },
      { at: '2079-03-12T11:48:00.000Z', status: 'resolu', note: "Correction d'orbite effectuée." },
    ],
  },
  {
    id: 'INC-002',
    title: 'Capteur de CO₂ défaillant, module de vie B',
    nature: 'Support vie',
    severity: 'faible',
    status: 'resolu',
    detectedAt: '2079-03-12T08:15:00.000Z',
    resolvedAt: '2079-03-12T09:05:00.000Z',
    description: "Un capteur affichait des valeurs incohérentes. Les capteurs voisins confirmaient que l'air du module était parfaitement normal.",
    resolution: 'Spc. T. Wong a remplacé le capteur par une pièce de rechange. Les mesures sont de nouveau fiables.',
    history: [
      { at: '2079-03-12T08:15:00.000Z', status: 'detecte', note: 'Valeurs incohérentes sur un capteur de CO₂.' },
      { at: '2079-03-12T08:21:00.000Z', status: 'en_cours', note: 'Contrôle croisé avec les capteurs voisins : air normal.' },
      { at: '2079-03-12T09:05:00.000Z', status: 'resolu', note: 'Capteur remplacé.' },
    ],
  },
  {
    id: 'INC-001',
    title: 'Coupure du lien Terre – Odyssey IV',
    nature: 'Communications',
    severity: 'moyenne',
    status: 'resolu',
    detectedAt: '2079-03-11T22:47:00.000Z',
    resolvedAt: '2079-03-11T23:30:00.000Z',
    description: "Une éruption de l'étoile Kepler-452 a perturbé l'antenne grand gain. Le lien avec le Centre de Contrôle Aurora a été coupé pendant 43 minutes.",
    resolution: "Spc. N. Davis a basculé sur la fréquence de secours puis réaligné l'antenne. Liaison rétablie, aucune donnée perdue.",
    history: [
      { at: '2079-03-11T22:47:00.000Z', status: 'detecte', note: 'Perte de signal constatée par le CCA.' },
      { at: '2079-03-11T22:55:00.000Z', status: 'en_cours', note: "Bascule sur la fréquence de secours, réalignement de l'antenne." },
      { at: '2079-03-11T23:30:00.000Z', status: 'resolu', note: 'Liaison rétablie. Aucune donnée perdue.' },
    ],
  },
];

// Alerte de veille du signal (utilisée tant que rien n'est enregistré).
// Tant que `visibility` vaut 'confidentiel', l'API ne publie ni le titre, ni le résumé, ni la source, ni le texte des mises à jour.
export const SEED_ALERT = {
  visibility: 'confidentiel',
  level: 'anomalie',
  code: 'SIG-0412',
  detectedAt: '2079-03-12T15:37:00.000Z',
  updatedAt: '2079-03-12T16:10:00.000Z',
  teaser:
    "Une activité inhabituelle a été repérée par les antennes de l'Odyssey IV. Elle est en cours d'analyse au Centre de Contrôle Aurora. Les détails seront communiqués ici dès qu'ils auront été vérifiés.",
  title: 'Un signal répétitif capté depuis la surface de Kepler-452c',
  summary:
    "Les antennes de l'Odyssey IV ont enregistré un signal radio qui se répète à intervalle régulier. Il ne correspond à aucune source connue, ni au vaisseau, ni à l'étoile Kepler-452. L'équipage est en sécurité et les analyses continuent.",
  source: 'Antenne grand gain · bande X',
  updates: [
    { id: 'MAJ-001', at: '2079-03-12T15:37:00.000Z', text: "Pic d'intensité inhabituel enregistré sur la bande X. Le signal est isolé du bruit de fond." },
    { id: 'MAJ-002', at: '2079-03-12T16:10:00.000Z', text: "Le signal se répète toutes les 47 secondes. L'hypothèse d'un écho de l'antenne est écartée." },
  ],
};
