import { useState } from 'react'
import { Card, PageTitle, Spinner } from '../components/ui'
import { FieldControl } from '../components/Form'
import { useDocEditor } from '../components/useDocEditor'

const BLANK = { label: '', address: '', phone: '', email: '', mapUrl: '', lat: null, lng: null, visible: false, order: 1 }

export default function Locations() {
  return (
    <>
      <PageTitle
        title="Contact locations"
        intro="The Contact page shows up to two locations. A location appears only when it is switched On. The circular map appears only when exact coordinates are entered, so no map is ever shown in the wrong place."
      />
      <LocationEditor id="location-1" n={1} />
      <LocationEditor id="location-2" n={2} />
      <Card title="How to find coordinates">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-stone">
          <li>Open Google Maps on a computer and find the studio.</li>
          <li>Right-click exactly on the building. The first line of the menu shows two numbers, like 17.4123, 78.4567.</li>
          <li>Click those numbers to copy them, then paste them into “Paste coordinates” above.</li>
        </ol>
      </Card>
    </>
  )
}

function LocationEditor({ id, n }: { id: string; n: number }) {
  const ed = useDocEditor('locations', id, { ...BLANK, order: n })
  const [coords, setCoords] = useState('')
  if (ed.loading) return <Spinner />
  const v = ed.values
  const set = (k: string) => (x: unknown) => ed.setValues({ ...v, [k]: x })
  return (
    <Card title={`Location ${n}`} help={v.visible ? 'Shown on the website.' : 'Hidden from the website.'}>
      <FieldControl field={{ key: 'visible', label: 'Show this location', type: 'toggle' }} value={v.visible} onChange={set('visible')} />
      <FieldControl field={{ key: 'label', label: 'Location name', type: 'text', placeholder: 'e.g. Hyderabad Studio' }} value={v.label} onChange={set('label')} />
      <FieldControl field={{ key: 'address', label: 'Full address', type: 'textarea', rows: 3 }} value={v.address} onChange={set('address')} />
      <div className="grid gap-5 sm:grid-cols-2">
        <FieldControl field={{ key: 'phone', label: 'Phone (optional)', type: 'text', placeholder: '+91 …' }} value={v.phone} onChange={set('phone')} />
        <FieldControl field={{ key: 'email', label: 'Email (optional)', type: 'text' }} value={v.email} onChange={set('email')} />
      </div>
      <FieldControl field={{ key: 'mapUrl', label: 'Map link (optional)', type: 'url', help: 'A Google Maps share link for the “Open in Maps” button. If empty, the coordinates are used.' }} value={v.mapUrl} onChange={set('mapUrl')} />
      <div>
        <label htmlFor={`${id}-paste`} className="block text-sm font-medium">Paste coordinates</label>
        <p className="mt-0.5 text-xs text-stone">Paste “latitude, longitude” from Google Maps and the two boxes below fill in.</p>
        <input
          id={`${id}-paste`}
          className="a-input mt-1.5"
          value={coords}
          placeholder="17.4123, 78.4567"
          onChange={(e) => {
            setCoords(e.target.value)
            const m = e.target.value.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/)
            if (m) ed.setValues({ ...v, lat: Number(m[1]), lng: Number(m[2]) })
          }}
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <FieldControl field={{ key: 'lat', label: 'Latitude', type: 'number' }} value={v.lat} onChange={set('lat')} />
        <FieldControl field={{ key: 'lng', label: 'Longitude', type: 'number' }} value={v.lng} onChange={set('lng')} />
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className="a-btn" disabled={!ed.dirty || ed.saving} onClick={ed.reset}>Cancel changes</button>
        <button type="button" className="a-btn-primary" disabled={!ed.dirty || ed.saving} onClick={() => ed.save()}>{ed.saving ? 'Saving…' : `Save location ${n}`}</button>
      </div>
    </Card>
  )
}
