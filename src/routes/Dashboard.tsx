import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { logout } from "../auth";
import { requestFarms } from "../socket";
import { useGameStore } from "../store";

export default function Dashboard() {
	const username = useGameStore((s) => s.username);
	const players = useGameStore((s) => s.players);
	const farms = useGameStore((s) => s.farms);
	const navigate = useNavigate();

	useEffect(() => {
		requestFarms();
	}, []);

	const mine = farms.find((f) => f.owner === username);
	const others = farms.filter((f) => f.owner !== username && f.is_public);

	async function onLogout() {
		await logout();
		navigate("/", { replace: true });
	}

	return (
		<div className="grange-page">
			<div className="mx-auto max-w-3xl p-6">
				<header className="grange-wood-panel mb-6 flex flex-wrap items-center justify-between gap-4">
					<div>
						<h1 className="grange-title text-2xl">DASHBOARD</h1>
						<p className="mt-1 text-xs font-bold text-[#d8c39e]">
							Logged in as <span className="text-[#f5b82e]">{username}</span>
						</p>
					</div>
					<button
						type="button"
						data-testid="logout"
						onClick={onLogout}
						className="grange-btn-danger px-3 py-1.5 text-xs"
					>
						Sign out
					</button>
				</header>

				<section className="grange-wood-panel mb-6 !p-0 overflow-hidden">
					<div className="grange-header justify-between">
						<h2 className="grange-title text-lg">YOUR FARM</h2>
						<Link
							to="/world"
							className="grange-btn px-4 py-1.5 text-xs no-underline"
						>
							Go to field
						</Link>
					</div>
					<div className="p-4">
						<div className="grange-parchment-well">
							{mine ? (
								<p className="m-0 text-sm font-bold text-[#2b1709]">
									{mine.tiles} tilled · {mine.planted} growing · {mine.ready}{" "}
									ready · {mine.tomatoes} tomatoes
								</p>
							) : (
								<p className="m-0 text-sm text-[#4d2f18]">
									Preparing your farm…
								</p>
							)}
						</div>
					</div>
				</section>

				<section className="grange-wood-panel mb-6 !p-0 overflow-hidden">
					<div className="grange-header">
						<h2 className="grange-title text-lg">OTHER FARMS</h2>
					</div>
					<div className="p-4">
						<div className="grange-parchment-well">
							{others.length === 0 ? (
								<p className="m-0 text-sm text-[#4d2f18]">
									No other farms yet. Invite a friend to register.
								</p>
							) : (
								<ul className="m-0 flex list-none flex-col gap-3 p-0">
									{others.map((f) => (
										<li
											key={f.owner}
											className="grange-item-card flex items-center justify-between gap-4"
										>
											<div>
												<p className="m-0 font-display text-sm font-bold text-[#2b1709]">
													{f.owner}
												</p>
												<p className="m-0 mt-1 text-xs font-bold text-[#4d2f18]">
													{f.tiles} tilled · {f.planted} growing · {f.ready}{" "}
													ready
												</p>
											</div>
											<button
												type="button"
												disabled={mine?.has_train === false}
												title={
													mine?.has_train === false
														? "Obtain the train to visit other farms"
														: undefined
												}
												onClick={() => navigate(`/farms/${f.owner}`)}
												className={`grange-btn px-3 py-1.5 text-xs ${
													mine?.has_train === false
														? "cursor-not-allowed opacity-40"
														: ""
												}`}
											>
												Visit
											</button>
										</li>
									))}
								</ul>
							)}
						</div>
					</div>
				</section>

				<section className="grange-wood-panel !p-0 overflow-hidden">
					<div className="grange-header">
						<h2 className="grange-title text-lg">PLAYERS</h2>
					</div>
					<div className="p-4">
						<div className="grange-parchment-well">
							{players.length === 0 ? (
								<p className="m-0 text-sm text-[#4d2f18]">No players yet.</p>
							) : (
								<ul className="m-0 flex list-none flex-col gap-2 p-0">
									{players.map((p) => (
										<li
											key={p.name}
											className="grange-item-card flex justify-between px-3 py-2 text-sm font-bold text-[#2b1709]"
										>
											<span>{p.name}</span>
										</li>
									))}
								</ul>
							)}
						</div>
					</div>
				</section>
			</div>
		</div>
	);
}
