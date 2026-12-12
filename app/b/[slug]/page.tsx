import { ShopDashboard } from "@/components/shop-dashboard";

export default async function ShopPage({ params }: { params: Promise<{slug: string}> }) {
  const {slug} = await params;
  return <ShopDashboard slug={slug} />;
}
