export type SurfSpot = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  notes: string;
};

export const SURF_SPOTS: SurfSpot[] = [
  {
    id: "malibu-first-point",
    name: "Malibu First Point",
    lat: 34.0259,
    lon: -118.7798,
    notes: "Longboard wave. Better on clean lines and lighter wind."
  },
  {
    id: "ocean-beach-sf",
    name: "Ocean Beach SF",
    lat: 37.7594,
    lon: -122.5116,
    notes: "Powerful beach break. Quickly gets heavy as swell rises."
  },
  {
    id: "huntington-pier",
    name: "Huntington Pier",
    lat: 33.6552,
    lon: -118.0031,
    notes: "Peaky beach break near pier. Wind can ruin shape quickly."
  }
];

export function getSpotById(spotId: string): SurfSpot | undefined {
  return SURF_SPOTS.find((spot) => spot.id === spotId);
}
