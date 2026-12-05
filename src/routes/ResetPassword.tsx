import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { resetPassword } from "../auth";

const inputClass = "grange-input text-sm";
const labelClass =
	"flex flex-col gap-1 text-xs font-bold uppercase tracking-wider text-[#2b1709]";

/** Completes a password reset with the token from the emailed link. */
export default function ResetPassword() {
	const [params] = useSearchParams();
	const token = params.get("token") ?? "";
	const [password, setPassword] = useState("");
	const [status, setStatus] = useState("");
	const [busy, setBusy] = useState(false);

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (busy) return;
		setBusy(true);
		setStatus("");
		try {
			const res = await resetPassword(token, password);
			setStatus(
				res.ok
					? "Password updated. You can sign in now."
					: (res.error ?? "Could not reset the password."),
			);
		} catch {
			setStatus("Could not reach the server");
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="grange-page flex min-h-screen flex-col items-center justify-center gap-4 p-4">
			<Link
				to="/login"
				className="text-xs font-bold uppercase tracking-widest text-[#d8c39e] underline-offset-4 hover:text-[#f0c040] hover:underline"
			>
				← Back to sign in
			</Link>
			<div className="grange-wood-panel w-full max-w-sm !p-0 overflow-hidden">
				<div className="grange-header justify-center !py-3.5">
					<h1 className="grange-title text-xl">Choose a New Password</h1>
				</div>
				<div className="p-4">
					<div className="grange-parchment-well">
						<form onSubmit={submit} className="flex flex-col gap-4">
							<label className={labelClass}>
								New password
								<input
									data-testid="reset-password"
									type="password"
									autoComplete="new-password"
									value={password}
									onChange={(e) => setPassword(e.target.value)}
									className={inputClass}
								/>
							</label>
							<button
								type="submit"
								data-testid="reset-submit"
								disabled={busy}
								className="grange-btn w-full py-2 text-sm"
							>
								Update password
							</button>
						</form>
						{status && (
							<p
								data-testid="reset-status"
								className="mt-4 rounded border-2 border-[#233311] bg-[#6b8e3d]/20 px-3 py-2 text-center text-xs font-bold text-[#233311]"
							>
								{status}
							</p>
						)}
					</div>
				</div>
			</div>
		</div>
	);
}
