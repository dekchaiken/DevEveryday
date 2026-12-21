import { ShopStudio } from "@/components/shop/ShopStudio";
import { getShop } from "@/lib/shop";
import { requireAdminPage } from "@/lib/adminGuard";

export default async function AdminShopPage() {
  await requireAdminPage();
  return <ShopStudio initial={getShop()} />;
}
