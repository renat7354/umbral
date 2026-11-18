import { createHmac } from 'node:crypto';

/**
 * La sesión va firmada, no guardada.
 *
 * Antes se guardaban los tokens en memoria, y eso significaba que **cada
 * reinicio del servidor cerraba la sesión**. En desarrollo el servidor se
 * reinicia con cada cambio, así que acababas escribiendo la clave cada dos
 * minutos; y en producción, cada despliegue te echaba.
 *
 * Con una firma derivada de la clave de acceso no hace falta estado: el
 * servidor recalcula y compara. Cambiar la clave invalida todas las sesiones,
 * que para una aplicación de un solo usuario es exactamente el comportamiento
 * que se quiere.
 */
export function firmaDeSesion(claveAcceso: string): string {
  return createHmac('sha256', claveAcceso).update('umbral-sesion-v1').digest('hex');
}
