import { AppProviders } from '@/components/providers/AppProviders'
import { AppRouter } from '@/router'

export default function App() {
  return (
    <AppProviders>
      <AppRouter />
    </AppProviders>
  )
}
