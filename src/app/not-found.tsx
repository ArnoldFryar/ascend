import Link from 'next/link';
export default function NotFound() {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6 text-center">
      <div><h1 className="text-lg font-semibold">Not found</h1><p className="mt-2 text-sm text-text-2">That record does not exist or is not yours.</p><Link href="/" className="mt-4 inline-block text-sm font-medium text-accent hover:underline">Command Center</Link></div>
    </div>
  );
}
