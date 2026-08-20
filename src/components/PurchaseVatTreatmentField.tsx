import { AppSelect } from './AppSelect'
import {
  getPurchaseVatOption,
  purchaseVatOptions,
  type PurchaseVatTreatment,
} from '../lib/purchase-vat'

type PurchaseVatTreatmentFieldProps = {
  eligible: boolean
  treatment: PurchaseVatTreatment | ''
  rate: string
  onTreatmentChange: (value: PurchaseVatTreatment | '') => void
  onRateChange: (value: string) => void
  idPrefix?: string
}

export function PurchaseVatTreatmentField({
  eligible,
  treatment,
  rate,
  onTreatmentChange,
  onRateChange,
  idPrefix = 'purchase',
}: PurchaseVatTreatmentFieldProps) {
  const selected = getPurchaseVatOption(treatment)
  const editableRate = selected?.allowsCustomRate === true
  const displayedRate = selected?.fixedRate === undefined ? rate : String(selected.fixedRate)

  return <>
    <div>
      <label className="field-label" htmlFor={`${idPrefix}-vat-treatment`}>How VAT applies *</label>
      <AppSelect
        id={`${idPrefix}-vat-treatment`}
        className="field-select"
        value={eligible ? treatment : 'NoVat'}
        disabled={!eligible}
        required
        onChange={(event) => onTreatmentChange(event.target.value as PurchaseVatTreatment | '')}
      >
        <option value="" disabled>Choose a VAT option</option>
        {purchaseVatOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </AppSelect>
      <p className="field-help">
        {eligible
          ? selected?.description ?? 'Choose the VAT option shown on the supplier receipt or invoice.'
          : 'VAT can be recorded only for Manchester purchases paid in GBP.'}
      </p>
    </div>
    <div>
      <label className="field-label" htmlFor={`${idPrefix}-vat-rate`}>VAT rate (%)</label>
      <input
        id={`${idPrefix}-vat-rate`}
        className="field-input"
        type="number"
        min="0"
        max="100"
        step="0.01"
        value={eligible ? displayedRate : '0'}
        disabled={!eligible || !editableRate}
        onChange={(event) => onRateChange(event.target.value)}
      />
      <p className="field-help">The VAT is taken from the total already paid. It is not added again.</p>
    </div>
  </>
}
