import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import Corrigendum from '../src/pages/Corrigendum'
import ViewApplication from '../src/pages/ViewApplication'
import { fetchJson, uploadPublicFile } from '../src/lib/api'

vi.mock('../src/lib/api', () => ({
    createAuthHeaders: headers => headers,
    fetchJson: vi.fn(),
    toAbsoluteFileUrl: url => url,
    uploadPublicFile: vi.fn(),
}))

const path = '/zp-staff/drive/corrigendum'
const response = corrigendum => ({ result: true, data: { applicationName: 'Drive', corrigendum } })
const show = (initialPath = path) => render(
    <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
            <Route path="/zp-staff/view-application" element={<ViewApplication />} />
            <Route path="/zp-staff/:applicationId/corrigendum" element={<Corrigendum />} />
        </Routes>
    </MemoryRouter>,
)

it('only shows the creator action and routes to the selected application', async () => {
    fetchJson.mockResolvedValueOnce({ result: true, data: { applicationList: [
        { id: 'other', name: 'Other', allowCorrigendum: false },
        { id: 'drive', name: 'Drive', allowEdit: false, allowCorrigendum: true },
    ] } }).mockResolvedValueOnce(response([]))
    show('/zp-staff/view-application')
    fireEvent.click(await screen.findByRole('button', { name: 'Add/Edit Corrigendum' }))
    expect(await screen.findByLabelText(/Name of corrigendum/)).toBeInTheDocument()
    expect(fetchJson).toHaveBeenLastCalledWith(path, expect.anything())
})

it('submits the public upload asset and the chosen publication flag', async () => {
    fetchJson.mockResolvedValueOnce(response([]))
        .mockResolvedValueOnce({ result: true, data: 'success' })
        .mockResolvedValueOnce(response([{ name: 'Dates', active: true, assetName: 'asset.pdf' }]))
    uploadPublicFile.mockResolvedValueOnce({ result: true, data: 'asset.pdf' })
    show()
    fireEvent.change(await screen.findByLabelText(/Name of corrigendum/), { target: { value: ' Dates ' } })
    const submit = screen.getByRole('button', { name: 'Submit' })
    expect(submit).toBeDisabled()
    const file = new File(['notice'], 'notice.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByLabelText('Upload Corrigendum'), { target: { files: [file] } })
    expect(uploadPublicFile).toHaveBeenCalledWith(file)
    fireEvent.click(screen.getByLabelText('Publish on HomePage'))
    await waitFor(() => expect(submit).toBeEnabled())
    fireEvent.click(submit)
    expect(await screen.findByText('Published')).toBeInTheDocument()
    expect(fetchJson).toHaveBeenNthCalledWith(2, path, expect.objectContaining({
        method: 'POST', body: JSON.stringify({ name: 'Dates', assetName: 'asset.pdf', active: true }),
    }))
})

it('edits a selected notice and retains the file when changing publication only', async () => {
    const original = { name: 'Dates', assetName: 'dates.pdf', active: true, updatedAt: '2026-12-10T10:00:00Z' }
    fetchJson.mockResolvedValueOnce(response([{ name: 'First', active: false }, original]))
        .mockResolvedValueOnce({ result: false, errorMessage: 'Reload the page' })
    show()
    fireEvent.click((await screen.findAllByRole('button', { name: 'Edit' }))[1])
    const checkbox = screen.getByLabelText('Publish on HomePage')
    expect(checkbox).toBeChecked()
    fireEvent.click(checkbox)
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(await screen.findByText('Reload the page')).toBeInTheDocument()
    const payload = JSON.parse(fetchJson.mock.calls[1][1].body)
    expect(payload).toEqual({ ...original, index: 1, active: false })
    expect(uploadPublicFile).not.toHaveBeenCalled()
    expect(screen.getByLabelText(/Name of corrigendum/)).toHaveValue('Dates')
})

it('requires a successful replacement upload before submitting the edited notice', async () => {
    fetchJson.mockResolvedValueOnce(response([{ name: 'Dates', assetName: 'old.pdf', active: true }]))
    uploadPublicFile.mockRejectedValueOnce(new Error('Failed'))
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    fireEvent.change(screen.getByLabelText('Replace Corrigendum'), {
        target: { files: [new File(['revision'], 'new.pdf')] },
    })
    expect(await screen.findByText(/Failed to upload/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled()
    expect(fetchJson).toHaveBeenCalledTimes(1)
})
