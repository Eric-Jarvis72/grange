import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import type { AuthUser } from "../../shared/auth";
import { verifyEmail } from "../auth";
import { AccountCreatedDialog } from "./AccountCreatedDialog";

/**
 * Lands here from the emailed verification link. A successful verify starts a
 * session, so the account gets the celebration box first; Continue enters the
 * new farm. A bad link just explains why it failed.
 */
export default function VerifyEmail() {
	const [params] = useSearchParams();
	const token = params.get("token") ?? "";
	const [status, setStatus] = useState("Verifying your email…");
	const [created, setCreated] = useState<AuthUser | null>(null);
	const navigate = useNavigate();

	useEffect(() => {
		if (!token) {
			setStatus("This verification link is invalid or expired.");
			return;
		}

		let live = true;
		verifyEmail(token).then((res) => {
			if (!live) return;
			if (res.ok && res.user) {
				setCreated(res.user);
			} else {
				setStatus(res.error ?? "This verification link is invalid or expired.");
			}
		});
		return () => {
			live = false;
		};
	}, [token]);

	if (created) {
		return (
			<AccountCreatedDialog
				username={created.username}
				onContinue={() => navigate("/world")}
			/>
		);
	}

	return (
		<div className="grange-page flex min-h-screen flex-col items-center justify-center gap-4 p-4">
			<Link
				to="/"
				className="text-xs font-bold uppercase tracking-widest text-[#d8c39e] underline-offset-4 hover:text-[#f0c040] hover:underline"
			>
				← Back to main menu
			</Link>
			<div className="grange-wood-panel w-full max-w-sm !p-0 overflow-hidden">
				<div className="grange-header justify-center !py-3.5">
					<h1 className="grange-title text-xl">Verify Email</h1>
				</div>
				<div className="p-4">
					<div className="grange-parchment-well">
						<p
							data-testid="verify-status"
							className="text-center text-sm font-bold text-[#2b1709]"
						>
							{status}
						</p>
					</div>
				</div>
			</div>
		</div>
	);
}
