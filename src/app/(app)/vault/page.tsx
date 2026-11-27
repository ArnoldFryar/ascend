import type { Metadata } from 'next';
import { ModulePreview } from '@/components/module-preview';

export const metadata: Metadata = { title: 'Knowledge Vault' };

export default function VaultPage() {
  return (
    <ModulePreview title="Knowledge Vault" description="Notes, concepts, frameworks, and lessons learned, linked to competencies, courses, goals, and assessments."
      today={['The database already supports entries with full-text search, tags, cross-links, source attribution, flashcards, and review scheduling.', 'Delayed recall rate on the Command Center will populate from flashcard reviews once this module ships.']}
      next={['Capture and edit entries with tags and links.', 'Full-text search.', 'Flashcards with spaced repetition.', 'AI-assisted organization, always labelled as AI output and kept separate from your original material.']} />
  );
}
