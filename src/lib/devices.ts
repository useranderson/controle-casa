export type DeviceSummary = {
  id: string;
  name: string;
  issue?: string;
};

export type DeviceCatalog = {
  devices: DeviceSummary[];
  error?: string;
};
