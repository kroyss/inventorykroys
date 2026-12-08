import { connection } from 'next/server'
import { marca } from '@/lib/marca'
import LoginForm from '@/components/login/LoginForm'

// 08-12 (SEO): Google la marcaba como «duplicada sin canónica» (también con ?callbackUrl). Un login no sirve en los resultados.
export const metadata = { title: 'Entrar', robots: { index: false, follow: true } }

export default async function LoginPage() {
  await connection()   // la marca es del contenedor (tiempo de ejecución), no del build
  return <LoginForm marca={marca()} />
}
