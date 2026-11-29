import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { avisosHabilitados } from '@/lib/avisosTelegram'

export const metadata = { title: 'Mis avisos' }

// Menú de la cuenta → Mis avisos: Telegram de cada persona (lib/avisosTelegram.ts).
export default async function MisAvisosPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/login')
  if (!(await avisosHabilitados(session.user.organizacionId))) redirect('/')
  // 28-11: Mis avisos vive dentro de Mi cuenta (tarjeta «Mis avisos en Telegram»). Esta dirección queda para los enlaces
  // viejos y los botones del bot de Telegram: lleva ahí.
  redirect('/mi-cuenta#mis-avisos')
}
