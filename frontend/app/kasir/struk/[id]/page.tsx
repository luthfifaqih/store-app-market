import { PosReceipt } from "@/components/pos/receipt";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PosReceipt id={id} />;
}
