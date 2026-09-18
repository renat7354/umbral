/**
 * Comprobación de conectividad con la API.
 *
 * Diagnóstico rápido para cuando el motor devuelve "Connection error": dice si
 * la clave está puesta, si se llega a la API y si el modelo configurado
 * responde. No imprime nunca la clave.
 *
 *   npm run probar --workspace @umbral/server
 */

import { cargarConfig } from './config.js';
import { confiarEnCertificadosDelSistema } from './util/certificados.js';

const config = cargarConfig();
const certificados = confiarEnCertificadosDelSistema();

console.log('');
console.log('  Proveedor configurado :', config.proveedorModelo);
console.log('  Clave presente        :', config.anthropicApiKey.length > 0 ? `sí (${config.anthropicApiKey.length} caracteres)` : 'NO');
console.log('  Modelo del Narrador   :', config.modeloNarrador);
console.log('  Modelo del Director   :', config.modeloDirector);
console.log('  ANTHROPIC_BASE_URL    :', process.env['ANTHROPIC_BASE_URL'] ?? '(por defecto)');
console.log('  Certificados          :', certificados.detalle);
console.log('');

if (config.anthropicApiKey.length === 0) {
  console.log('  ✗ No hay clave. Pon ANTHROPIC_API_KEY en el .env de la raíz.');
  process.exit(1);
}

async function intentar(etiqueta: string, ejecutar: () => Promise<string>) {
  process.stdout.write(`  ${etiqueta.padEnd(34)}`);
  try {
    console.log('✓ ' + (await ejecutar()));
    return true;
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : String(error);
    const causa = error instanceof Error && error.cause ? String(error.cause) : '';
    console.log(`✗ ${mensaje}${causa ? ` (${causa})` : ''}`);

    if (/certificate|self.signed|unable to verify/i.test(`${mensaje} ${causa}`)) {
      console.log('');
      console.log('    Es un problema de certificados, no de tu clave.');
      console.log('    Algo en esta máquina inspecciona el tráfico HTTPS —antivirus con');
      console.log('    escaneo SSL o un proxy— y Node no reconoce su certificado raíz.');
      console.log('');
      console.log('    Umbral ya intenta usar el almacén del sistema por su cuenta. Si');
      console.log('    aun así falla, arranca con:');
      console.log('');
      console.log('      $env:NODE_OPTIONS="--use-system-ca"; npm run dev      (PowerShell)');
      console.log('');
    }
    return false;
  }
}

const llega = await intentar('Alcanzar api.anthropic.com', async () => {
  const r = await fetch('https://api.anthropic.com/v1/models?limit=1', {
    headers: { 'x-api-key': config.anthropicApiKey, 'anthropic-version': '2023-06-01' },
  });
  if (r.status === 401) throw new Error('la clave no es válida (401)');
  if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
  return `HTTP ${r.status}`;
});

if (llega) {
  for (const modelo of [config.modeloDirector, config.modeloNarrador]) {
    await intentar(`Modelo ${modelo}`, async () => {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': config.anthropicApiKey,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: modelo,
          max_tokens: 16,
          messages: [{ role: 'user', content: 'Di "listo" y nada más.' }],
        }),
      });
      const cuerpo = (await r.json()) as {
        error?: { message?: string };
        usage?: { input_tokens: number; output_tokens: number };
      };
      if (!r.ok) throw new Error(cuerpo.error?.message ?? `${r.status} ${r.statusText}`);
      return `responde (${cuerpo.usage?.input_tokens ?? 0} tk entrada)`;
    });
  }
}

console.log('');
