// Composant Alpine : lit les codes-barres avec la caméra et les envoie à la page (méthode `lookup`).
// Compilé avec `npm run build:js` (ZXing est embarqué dans le fichier produit).
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';

const FORMATS = [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128];
const PREFERENCE = 'pas-de-gaspi.camera';

export default function barcodeScanner({ wire }) {
    return {
        active: false,
        error: '',
        controls: null,
        lastCode: '',
        lastAt: 0,

        // Si la caméra était allumée au dernier scan, elle se rallume toute seule.
        init() {
            try { if (localStorage.getItem(PREFERENCE) === '1') this.start(true); } catch { /* stockage indisponible */ }
        },

        async start(voulu = false) {
            this.error = '';
            if (!navigator.mediaDevices?.getUserMedia) {
                this.error = 'La caméra demande une connexion sécurisée (https ou localhost).';
                return;
            }
            try {
                const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, FORMATS]]);
                const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 });
                this.controls = await reader.decodeFromConstraints(
                    { video: { facingMode: { ideal: 'environment' } }, audio: false },
                    this.$refs.video,
                    (result) => { if (result) this.found(result.getText()); },
                );
                this.active = true;
                if (voulu) try { localStorage.setItem(PREFERENCE, '1'); } catch { /* ignoré */ }
            } catch (e) {
                this.error = e?.name === 'NotAllowedError' ? 'Accès à la caméra refusé.' : String(e?.message ?? e);
            }
        },

        // voulu = clic sur « Arrêter » : on ne rallumera plus la caméra automatiquement.
        stop(voulu = false) {
            this.controls?.stop();
            this.controls = null;
            this.active = false;
            if (voulu) try { localStorage.removeItem(PREFERENCE); } catch { /* ignoré */ }
        },

        // Un même code lu plusieurs fois de suite n'est envoyé qu'une fois toutes les 4 secondes.
        found(code) {
            const now = Date.now();
            if (wire.step !== 'attente' || (code === this.lastCode && now - this.lastAt < 4000)) return;
            this.lastCode = code;
            this.lastAt = now;
            navigator.vibrate?.(60);
            wire.$call('lookup', code);
        },

        destroy() { this.stop(); },
    };
}
