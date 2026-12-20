/** Sons et vibrations de la correction, selon les réglages. */
let ctx: AudioContext | null = null;

function note(freq: number, debut: number, duree: number, volume = 0.12) {
	if (!ctx) return;
	const osc = ctx.createOscillator();
	const gain = ctx.createGain();
	osc.type = 'sine';
	osc.frequency.value = freq;
	gain.gain.setValueAtTime(0, ctx.currentTime + debut);
	gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + debut + 0.015);
	gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + debut + duree);
	osc.connect(gain).connect(ctx.destination);
	osc.start(ctx.currentTime + debut);
	osc.stop(ctx.currentTime + debut + duree + 0.02);
}

export function retour(juste: boolean, reglages: { sons: boolean; vibrations: boolean }): void {
	if (reglages.vibrations && 'vibrate' in navigator) {
		try {
			navigator.vibrate(juste ? 25 : [40, 60, 40]);
		} catch {
			/* non pris en charge */
		}
	}
	if (!reglages.sons) return;
	try {
		ctx ??= new AudioContext();
		if (ctx.state === 'suspended') void ctx.resume();
		if (juste) {
			note(660, 0, 0.12);
			note(880, 0.09, 0.18);
		} else {
			note(260, 0, 0.22, 0.1);
		}
	} catch {
		/* pas d'audio disponible */
	}
}
