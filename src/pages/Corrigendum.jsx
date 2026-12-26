import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import FileUploadField from '../components/application/FileUploadField'
import InlineMessage from '../components/ui/InlineMessage'
import PageLoader from '../components/ui/PageLoader'
import { createAuthHeaders, fetchJson, uploadPublicFile } from '../lib/api'
import '../components/application/ApplicationFormPage.css'
import './Corrigendum.css'

const emptyDraft = { name: '', assetName: '', active: false }

function CorrigendumForm({ applicationId }) {
    const navigate = useNavigate()
    const path = `/zp-staff/${applicationId}/corrigendum`
    const [application, setApplication] = useState(null)
    const [draft, setDraft] = useState(emptyDraft)
    const [uploading, setUploading] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState('')
    const [saved, setSaved] = useState(false)
    const busy = uploading || submitting

    useEffect(() => {
        if (application) return

        const controller = new AbortController()
        async function load() {
            try {
                const response = await fetchJson(path, {
                    headers: createAuthHeaders(),
                    signal: controller.signal,
                })
                if (!response.result || !Array.isArray(response.data?.corrigendum)) {
                    throw new Error(response.errorMessage || 'Could not load corrigenda.')
                }
                if (!controller.signal.aborted) setApplication(response.data)
            } catch (err) {
                if (!controller.signal.aborted) setError(err.message)
            }
        }
        load()
        return () => controller.abort()
    }, [path, application])

    const selectDraft = (notice, index) => {
        setDraft(notice ? {
            index,
            updatedAt: notice.updatedAt,
            name: notice.name,
            assetName: notice.assetName,
            active: notice.active,
        } : emptyDraft)
        setError('')
        setSaved(false)
    }

    const upload = async (file) => {
        setUploading(true)
        setDraft(current => ({ ...current, assetName: '' }))
        setError('')
        setSaved(false)
        try {
            const response = await uploadPublicFile(file)
            if (!response.result || typeof response.data !== 'string' || !response.data.trim()) {
                throw new Error('Upload failed')
            }
            setDraft(current => ({ ...current, assetName: response.data }))
        } catch {
            setError('Failed to upload corrigendum. Please try again.')
        } finally {
            setUploading(false)
        }
    }

    const submit = async (event) => {
        event.preventDefault()
        if (busy || !draft.name.trim() || !draft.assetName) return
        setSubmitting(true)
        setError('')
        try {
            const response = await fetchJson(path, {
                method: 'POST',
                headers: createAuthHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({ ...draft, name: draft.name.trim() }),
            })
            if (!response.result || response.data !== 'success') {
                throw new Error(response.errorMessage || 'Could not save corrigendum.')
            }
            setDraft(emptyDraft)
            setSaved(true)
            setApplication(null)
        } catch (err) {
            setError(err.message)
        } finally {
            setSubmitting(false)
        }
    }

    const back = (
        <button type="button" className="secondary-btn" disabled={busy}
            onClick={() => navigate('/zp-staff/dashboard')}>
            Back to Dashboard
        </button>
    )

    return (
        <div className="page-container">
            <div className="page-content">
                <div className="page-header">
                    <h1>Add/Edit Corrigendum</h1>
                    {application && <p>{application.applicationName}</p>}
                </div>
                {saved && <InlineMessage variant="success">Corrigendum saved.</InlineMessage>}
                {!application && (error ? (
                    <div className="form-container">
                        <InlineMessage>{error}</InlineMessage>
                        {back}
                    </div>
                ) : <PageLoader message="Loading corrigenda..." />)}
                {application && (
                    <form className="form-container" onSubmit={submit}>
                        {application.corrigendum.length > 0 && (
                            <ul className="corrigendum-list">
                                {application.corrigendum.map((notice, index) => (
                                    <li key={index}>
                                        <a href={notice.url} target="_blank" rel="noopener noreferrer">{notice.name}</a>
                                        <span>{notice.active ? 'Published' : 'Draft'}</span>
                                        <button type="button" className="secondary-btn" disabled={busy}
                                            onClick={() => selectDraft(notice, index)}>
                                            Edit
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {draft.index !== undefined && (
                            <div className="corrigendum-editing">
                                <strong>Editing {application.corrigendum[draft.index].name}</strong>
                                <button type="button" className="secondary-btn" disabled={busy}
                                    onClick={() => selectDraft()}>
                                    Add New Corrigendum
                                </button>
                            </div>
                        )}
                        <div className="form-field">
                            <label htmlFor="corrigendum-name">Name of corrigendum <span className="required">*</span></label>
                            <input id="corrigendum-name" type="text" value={draft.name} required disabled={busy}
                                onChange={event => {
                                    setSaved(false)
                                    setDraft({ ...draft, name: event.target.value })
                                }}
                            />
                        </div>
                        <FileUploadField
                            id="corrigendum-file"
                            label="Corrigendum"
                            value={draft.assetName}
                            uploadedLabel="Replace Corrigendum"
                            isUploading={uploading}
                            isDisabled={submitting}
                            onUpload={upload}
                        />
                        <div className="form-field checkbox-field">
                            <label>
                                <input type="checkbox" checked={draft.active} disabled={busy}
                                    onChange={event => setDraft({ ...draft, active: event.target.checked })}
                                />
                                Publish on HomePage
                            </label>
                        </div>
                        <InlineMessage>{error}</InlineMessage>
                        <div className="form-actions">
                            {back}
                            <button type="submit" className="primary-btn"
                                disabled={busy || !draft.name.trim() || !draft.assetName}>
                                {submitting ? 'Submitting...' : 'Submit'}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    )
}

export default function Corrigendum() {
    const { applicationId } = useParams()
    return <CorrigendumForm key={applicationId} applicationId={applicationId} />
}
