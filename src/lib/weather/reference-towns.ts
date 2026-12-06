/**
 * Forty French towns, big cities and préfectures, spread over every region
 * of mainland France and Corsica: the yardstick of the « France » anecdotes.
 * Public, generic data; coordinates of the town centres.
 */
import type { Place } from '../domain'

export type ReferenceTown = Place & { name: string; region: string }

const PACA = 'Provence-Alpes-Côte d’Azur'
const ARA = 'Auvergne-Rhône-Alpes'

export const REFERENCE_TOWNS: readonly ReferenceTown[] = [
  // Hauts-de-France
  { name: 'Lille', region: 'Nord, Hauts-de-France', latitude: 50.633, longitude: 3.0586 },
  { name: 'Amiens', region: 'Somme, Hauts-de-France', latitude: 49.8942, longitude: 2.2957 },
  // Normandie
  { name: 'Rouen', region: 'Seine-Maritime, Normandie', latitude: 49.4431, longitude: 1.0993 },
  { name: 'Caen', region: 'Calvados, Normandie', latitude: 49.1829, longitude: -0.3707 },
  {
    name: 'Cherbourg-en-Cotentin',
    region: 'Manche, Normandie',
    latitude: 49.6398,
    longitude: -1.6164,
  },
  // Île-de-France
  { name: 'Paris', region: 'Île-de-France', latitude: 48.8534, longitude: 2.3488 },
  // Bretagne
  { name: 'Brest', region: 'Finistère, Bretagne', latitude: 48.3904, longitude: -4.4861 },
  { name: 'Rennes', region: 'Ille-et-Vilaine, Bretagne', latitude: 48.1173, longitude: -1.6778 },
  // Pays de la Loire
  {
    name: 'Nantes',
    region: 'Loire-Atlantique, Pays de la Loire',
    latitude: 47.2184,
    longitude: -1.5536,
  },
  {
    name: 'Angers',
    region: 'Maine-et-Loire, Pays de la Loire',
    latitude: 47.4739,
    longitude: -0.5517,
  },
  { name: 'Le Mans', region: 'Sarthe, Pays de la Loire', latitude: 48.0061, longitude: 0.1996 },
  // Centre-Val de Loire
  {
    name: 'Tours',
    region: 'Indre-et-Loire, Centre-Val de Loire',
    latitude: 47.3936,
    longitude: 0.6848,
  },
  { name: 'Orléans', region: 'Loiret, Centre-Val de Loire', latitude: 47.9029, longitude: 1.9039 },
  { name: 'Bourges', region: 'Cher, Centre-Val de Loire', latitude: 47.081, longitude: 2.3988 },
  // Grand Est
  { name: 'Strasbourg', region: 'Bas-Rhin, Grand Est', latitude: 48.5734, longitude: 7.7521 },
  { name: 'Metz', region: 'Moselle, Grand Est', latitude: 49.1193, longitude: 6.1757 },
  { name: 'Reims', region: 'Marne, Grand Est', latitude: 49.2583, longitude: 4.0317 },
  // Bourgogne-Franche-Comté
  {
    name: 'Dijon',
    region: 'Côte-d’Or, Bourgogne-Franche-Comté',
    latitude: 47.322,
    longitude: 5.0415,
  },
  {
    name: 'Besançon',
    region: 'Doubs, Bourgogne-Franche-Comté',
    latitude: 47.2378,
    longitude: 6.0241,
  },
  // Auvergne-Rhône-Alpes
  { name: 'Lyon', region: `Rhône, ${ARA}`, latitude: 45.7485, longitude: 4.8467 },
  { name: 'Grenoble', region: `Isère, ${ARA}`, latitude: 45.1885, longitude: 5.7245 },
  { name: 'Annecy', region: `Haute-Savoie, ${ARA}`, latitude: 45.8992, longitude: 6.1294 },
  { name: 'Saint-Étienne', region: `Loire, ${ARA}`, latitude: 45.4397, longitude: 4.3872 },
  { name: 'Clermont-Ferrand', region: `Puy-de-Dôme, ${ARA}`, latitude: 45.7797, longitude: 3.0863 },
  // Nouvelle-Aquitaine
  {
    name: 'Bordeaux',
    region: 'Gironde, Nouvelle-Aquitaine',
    latitude: 44.8378,
    longitude: -0.5792,
  },
  {
    name: 'Limoges',
    region: 'Haute-Vienne, Nouvelle-Aquitaine',
    latitude: 45.8336,
    longitude: 1.2611,
  },
  { name: 'Poitiers', region: 'Vienne, Nouvelle-Aquitaine', latitude: 46.5802, longitude: 0.3404 },
  {
    name: 'La Rochelle',
    region: 'Charente-Maritime, Nouvelle-Aquitaine',
    latitude: 46.1603,
    longitude: -1.1511,
  },
  {
    name: 'Pau',
    region: 'Pyrénées-Atlantiques, Nouvelle-Aquitaine',
    latitude: 43.2951,
    longitude: -0.3708,
  },
  // Occitanie
  { name: 'Toulouse', region: 'Haute-Garonne, Occitanie', latitude: 43.6047, longitude: 1.4442 },
  { name: 'Montpellier', region: 'Hérault, Occitanie', latitude: 43.6108, longitude: 3.8767 },
  {
    name: 'Perpignan',
    region: 'Pyrénées-Orientales, Occitanie',
    latitude: 42.6887,
    longitude: 2.8948,
  },
  { name: 'Rodez', region: 'Aveyron, Occitanie', latitude: 44.3506, longitude: 2.575 },
  { name: 'Tarbes', region: 'Hautes-Pyrénées, Occitanie', latitude: 43.2328, longitude: 0.0781 },
  // Provence-Alpes-Côte d'Azur
  { name: 'Marseille', region: `Bouches-du-Rhône, ${PACA}`, latitude: 43.2965, longitude: 5.3698 },
  { name: 'Nice', region: `Alpes-Maritimes, ${PACA}`, latitude: 43.7102, longitude: 7.262 },
  { name: 'Toulon', region: `Var, ${PACA}`, latitude: 43.1242, longitude: 5.928 },
  { name: 'Gap', region: `Hautes-Alpes, ${PACA}`, latitude: 44.5594, longitude: 6.0786 },
  // Corse
  { name: 'Ajaccio', region: 'Corse-du-Sud, Corse', latitude: 41.9192, longitude: 8.7386 },
  { name: 'Bastia', region: 'Haute-Corse, Corse', latitude: 42.6977, longitude: 9.4508 },
]
