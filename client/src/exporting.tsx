import { api } from './api'
import { Form } from './ui'

/** Everything in this Potluck, as one file to keep. */
export function ExportForm({ onStarted, onCancel }: { onStarted: () => void; onCancel: () => void }) {
  return (
    <Form
      title="Download your data"
      submit="Download"
      onCancel={onCancel}
      onSubmit={async () => {
        // The browser would save the login page, or an error, as if it were the file.
        await api.me()
        const link = document.createElement('a')
        link.href = '/api/export'
        link.download = ''
        link.click()
        onStarted()
      }}
    >
      <p>
        One ZIP file with every plant, pot, photo and move, and all the care you've logged, as
        spreadsheets and a file other apps can read.
      </p>
      <p>It includes everyone's names and notes, so keep it somewhere private.</p>
      <p className="text-muted">
        Potluck can't load it back in. To restore Potluck itself, use its nightly backups.
      </p>
    </Form>
  )
}
