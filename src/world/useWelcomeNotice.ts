import { useEffect } from "react";
import { useNotificationStore } from "../notifications/notificationStore";

/**
 * Announces whose farm the player just entered in the notification feed, and
 * forwards farm hints into the feed beside the room's chat.
 */
export function useWelcomeNotice(
	target: string | undefined,
	isOwner: boolean,
	hudMessage?: string | null,
): void {
	const pushNotice = useNotificationStore((s) => s.push);

	useEffect(() => {
		if (!target) return;
		pushNotice(
			isOwner ? "Welcome to your farm." : `Visiting ${target}'s farm.`,
			"system",
		);
	}, [target, isOwner, pushNotice]);

	useEffect(() => {
		if (hudMessage) pushNotice(hudMessage, "system");
	}, [hudMessage, pushNotice]);
}
