export const dynamic = 'force-static';
export default function Offline() {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6 text-center">
      <div>
        <h1 className="text-xl font-semibold">You are offline</h1>
        <p className="mt-2 text-sm text-text-2">ASCEND needs a connection to load your data. Nothing is lost; reconnect and reload.</p>
      </div>
    </div>
  );
}
