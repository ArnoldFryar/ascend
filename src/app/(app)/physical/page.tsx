import type { Metadata } from 'next';
import { ModulePreview } from '@/components/module-preview';

export const metadata: Metadata = { title: 'Physical Performance' };

export default function PhysicalPage() {
  return (
    <ModulePreview title="Physical Performance" description="Measurable training progression: volume, strength, conditioning, personal records, and adherence."
      today={['Workout activities can be scheduled on the Training Board and logged on Today with time, quality, and difficulty.', 'Fitness counts in adherence, time invested, and training distribution.']}
      next={['Workout programs, exercise and set logging, volume and strength trends, personal records.', 'Manual entry and CSV import; a Vitruvian Trainer+ importer where its export format allows.', 'Recovery observations without medical interpretation or automated load prescriptions.']} />
  );
}
