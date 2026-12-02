import { permanentRedirect } from 'next/navigation'

// La calculadora pública (02-12-2026) se quitó el mismo día a pedido del dueño. Quien tenga el enlace viejo cae en la
// parte de Inventario de «Cómo funciona» (rentabilidad real después de comisión, envío y cambio).
export default function CalculadoraPage() {
  permanentRedirect('/como-funciona#inventario')
}
