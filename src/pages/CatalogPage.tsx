import { useSearchParams } from 'react-router'
import { PageContainer } from '@/components/layout/AppLayout'
import { PageHeader, Tabs } from '@/components/ui/misc'
import { ApModelsSection } from './ApModelsPage'
import { NetworkModelsSection } from './NetworkModelsSection'

type Tab = 'ap' | 'network'

export default function CatalogPage() {
  const [params, setParams] = useSearchParams()
  const tab: Tab = params.get('tab') === 'network' ? 'network' : 'ap'
  return (
    <PageContainer>
      <PageHeader
        title="Katalog Perangkat"
        description={
          tab === 'ap'
            ? 'Spesifikasi radio tiap model access point. Dipakai untuk menghitung coverage sinyal di denah.'
            : 'Spesifikasi port, PoE, dan kelas tiap model switch & router. Dipilih saat mendata perangkat.'
        }
        actions={
          <Tabs<Tab>
            value={tab}
            onChange={(v) => setParams(v === 'ap' ? {} : { tab: v }, { replace: true })}
            items={[
              { value: 'ap', label: 'Access Point' },
              { value: 'network', label: 'Switch & Router' },
            ]}
          />
        }
      />
      {tab === 'ap' ? <ApModelsSection /> : <NetworkModelsSection />}
    </PageContainer>
  )
}
