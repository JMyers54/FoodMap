import { RestaurantDetailScreen } from "@domain/discovery/restaurants/presentation/components/restaurant-detail-screen";
import { RestaurantModal } from "@domain/discovery/restaurants/presentation/components/restaurant-modal";

export default async function RestaurantModalPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    return (
        <RestaurantModal>
            <RestaurantDetailScreen id={id} />
        </RestaurantModal>
    );
}