import { createFileRoute, notFound } from '@tanstack/react-router'
import { IS_DEMO_BUILD } from '@shared/lib/demo-build'
import { DemoTopUpPage } from '@pages/demo/ui/DemoTopUpPage'

export const Route = createFileRoute('/demo-top-up')({
  beforeLoad: () => {
    if (!IS_DEMO_BUILD) throw notFound()
  },
  component: DemoTopUpPage,
})
