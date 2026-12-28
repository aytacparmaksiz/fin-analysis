import UsTerminalPage from '../page';

export default async function UsTickerPage({
  params,
}: {
  params: Promise<{ ticker: string }>;
}) {
  const { ticker } = await params;
  return <UsTerminalPage initialTicker={decodeURIComponent(ticker).toUpperCase()} />;
}
