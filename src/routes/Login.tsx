import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { login, register, resendVerification } from "../auth";

type Mode = "signin" | "signup";

const inputClass = "grange-input text-sm";
const labelClass =
	"flex flex-col gap-1 text-xs font-bold uppercase tracking-wider text-[#2b1709]";

export default function Login() {
	const [mode, setMode] = useState<Mode>("signin");
	const [username, setUsername] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState("");
	const [notice, setNotice] = useState("");
	const [unverified, setUnverified] = useState(false);
	const [busy, setBusy] = useState(false);
	const navigate = useNavigate();

	function switchMode(next: Mode) {
		setMode(next);
		setError("");
		setNotice("");
		setUnverified(false);
	}

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (busy) return;
		setBusy(true);
		setError("");
		setNotice("");
		setUnverified(false);
		try {
			if (mode === "signup") {
				const res = await register({
					username: username.trim(),
					email: email.trim(),
					password,
				});
				if (res.ok) {
					// No session yet: the account is locked until the emailed link
					// is opened, so stay on this screen and explain what happens next.
					setNotice(res.message ?? "Check your email to verify your account.");
				} else {
					setError(res.error ?? "Something went wrong");
				}
				return;
			}

			const res = await login({ username: username.trim(), password });
			if (res.ok && res.user) {
				// login() already stored the user and rebound the socket. Land on
				// the main menu, signed in; Continue enters the farm.
				navigate("/");
				return;
			}
			if (res.code === "unverified") setUnverified(true);
			setError(res.error ?? "Something went wrong");
		} catch {
			setError("Could not reach the server");
		} finally {
			setBusy(false);
		}
	}

	async function resend() {
		setNotice("");
		await resendVerification(email.trim() || username.trim());
		setNotice("If that account exists, a new verification link was sent.");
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
				<div className="grange-header flex-col !gap-1 !py-4 text-center">
					<h1 className="grange-title text-3xl">GRANGE</h1>
					<p className="m-0 text-[11px] font-bold tracking-[0.18em] text-[#fff6e5]/85">
						SOW · GROW · HARVEST
					</p>
				</div>

				<div className="p-4">
					<div className="grange-parchment-well">
						<form onSubmit={submit} className="flex flex-col gap-4">
							<label className={labelClass}>
								Username
								<input
									data-testid="username"
									autoComplete="username"
									value={username}
									onChange={(e) => setUsername(e.target.value)}
									className={inputClass}
								/>
							</label>

							{mode === "signup" && (
								<label className={labelClass}>
									Email
									<input
										data-testid="email"
										type="email"
										autoComplete="email"
										value={email}
										onChange={(e) => setEmail(e.target.value)}
										className={inputClass}
									/>
								</label>
							)}

							<label className={labelClass}>
								Password
								<input
									data-testid="password"
									type="password"
									autoComplete={
										mode === "signin" ? "current-password" : "new-password"
									}
									value={password}
									onChange={(e) => setPassword(e.target.value)}
									className={inputClass}
								/>
							</label>

							<button
								type="submit"
								disabled={busy}
								className="grange-btn w-full py-2.5 text-sm"
							>
								{mode === "signin" ? "Sign In" : "Create Account"}
							</button>

							{error && (
								<p
									data-testid="auth-error"
									className="rounded border-2 border-[#380e0a] bg-[#8c2d24]/15 px-3 py-2 text-center text-xs font-bold text-[#8c2d24]"
								>
									{error}
								</p>
							)}

							{unverified && (
								<button
									type="button"
									data-testid="resend-link"
									onClick={resend}
									className="text-center text-xs font-bold tracking-wider text-[#233311] underline underline-offset-2 hover:text-[#6b8e3d]"
								>
									Resend the verification email
								</button>
							)}

							{mode === "signup" && notice && (
								<p
									data-testid="auth-notice"
									className="rounded border-2 border-[#233311] bg-[#6b8e3d]/20 px-3 py-2 text-center text-xs font-bold text-[#233311]"
								>
									{notice}
								</p>
							)}

							{mode === "signin" && (
								<Link
									to="/forgot"
									data-testid="forgot-link"
									className="text-center text-xs font-bold tracking-wider text-[#4d2f18] underline-offset-2 hover:text-[#2b1709] hover:underline"
								>
									Forgot password?
								</Link>
							)}
						</form>
					</div>

					<button
						type="button"
						data-testid="toggle-mode"
						onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
						className="mt-3 w-full text-center text-xs font-bold tracking-wider text-[#fff6e5] underline-offset-4 hover:text-[#f0c040] hover:underline"
					>
						{mode === "signin"
							? "No account yet? Create one"
							: "Already registered? Sign in"}
					</button>
				</div>
			</div>
		</div>
	);
}
