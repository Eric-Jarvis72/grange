import {
	type FormEvent,
	type RefObject,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { emitUpdateFarmSettings } from "../socket";
import type { FarmMapScene } from "./FarmMapScene";
import "./farmSign.css";

const MAX_LENGTH = 160;

export function useFarmSign(
	scene: RefObject<FarmMapScene | null>,
	owner: string | null | undefined,
) {
	const [openOwner, setOpenOwner] = useState<string | null>(null);
	const open = useCallback(() => {
		if (!owner) return;
		scene.current?.setMenuPaused(true);
		setOpenOwner(owner);
	}, [scene, owner]);
	const close = useCallback(() => {
		scene.current?.setMenuPaused(false);
		setOpenOwner(null);
	}, [scene]);
	useEffect(() => {
		setOpenOwner((previous) => (previous === owner ? previous : null));
	}, [owner]);
	return { owner: openOwner === owner ? openOwner : null, open, close };
}

interface FarmSignProps {
	owner: string;
	text: string;
	editable: boolean;
	onClose: () => void;
}

export function FarmSign({ owner, text, editable, onClose }: FarmSignProps) {
	const dialog = useRef<HTMLDialogElement>(null);
	const [draft, setDraft] = useState(text);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		dialog.current?.showModal();
	}, []);

	function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!editable || saving) return;
		setSaving(true);
		setError(null);
		emitUpdateFarmSettings(owner, { sign_text: draft }, (result) => {
			setSaving(false);
			if (result.ok) onClose();
			else setError(result.error ?? "Could not save the sign.");
		});
	}

	return (
		<dialog
			ref={dialog}
			className="pause-panel farm-sign"
			aria-labelledby="farm-sign-title"
			data-testid="farm-sign-dialog"
			onKeyDown={(event) => event.stopPropagation()}
			onCancel={(event) => {
				event.preventDefault();
				if (!saving) onClose();
			}}
		>
			<h2 className="pause-title" id="farm-sign-title">
				Farm sign
			</h2>
			<form className="farm-sign-form" onSubmit={save}>
				{editable ? (
					<label>
						Message for visitors
						<textarea
							value={draft}
							maxLength={MAX_LENGTH}
							rows={4}
							disabled={saving}
							onChange={(event) => setDraft(event.currentTarget.value)}
						/>
						<small>
							{draft.length}/{MAX_LENGTH}
						</small>
					</label>
				) : (
					<p className="farm-sign-message">{text || "This sign is blank."}</p>
				)}
				{error && <p role="alert">{error}</p>}
				<div className="farm-sign-actions">
					<button
						className="pause-button"
						type="button"
						onClick={onClose}
						disabled={saving}
					>
						{editable ? "Cancel" : "Close"}
					</button>
					{editable && (
						<button className="pause-button" type="submit" disabled={saving}>
							Save
						</button>
					)}
				</div>
			</form>
		</dialog>
	);
}
