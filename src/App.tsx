import { DatabaseProvider } from './ui/DatabaseProvider.tsx'
import { Shell } from './ui/Shell.tsx'

export default function App() {
  return (
    <DatabaseProvider>
      <Shell />
    </DatabaseProvider>
  )
}
