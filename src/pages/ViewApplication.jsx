import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createAuthHeaders, fetchJson, toAbsoluteFileUrl } from '../lib/api'
import { formatDateDisplay } from '../lib/date'
import { naturalSort } from '../lib/sort'
import EmptyState from '../components/ui/EmptyState'
import InlineMessage from '../components/ui/InlineMessage'
import PageLoader from '../components/ui/PageLoader'
import './ViewApplication.css'

const FALLBACK_BANNER = `data:image/svg+xml;utf8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="200">'
    + '<rect width="800" height="200" fill="#e2e8f0"/>'
    + '<text x="400" y="106" font-family="sans-serif" font-size="20" fill="#64748b" text-anchor="middle">Banner Image</text>'
    + '</svg>',
)}`

const ViewApplication = () => {
    const navigate = useNavigate()
    const [applications, setApplications] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [selectedTaluka, setSelectedTaluka] = useState('')
    const [selectedVillage, setSelectedVillage] = useState('')
    const [selectedStatus, setSelectedStatus] = useState('')

    useEffect(() => {
        const controller = new AbortController()
        fetchJson('/zp-staff/applications', {
            method: 'GET',
            headers: createAuthHeaders(),
            signal: controller.signal,
        }).then(data => {
            if (!data.result || !Array.isArray(data.data?.applicationList)) {
                throw new Error('Invalid response format')
            }
            setApplications(data.data.applicationList)
        }).catch(() => {
            if (!controller.signal.aborted) setError('Failed to load applications. Please try again.')
        }).finally(() => {
            if (!controller.signal.aborted) setLoading(false)
        })
        return () => controller.abort()
    }, [])

    const getStatusColor = (status = '') => {
        switch (String(status).toLowerCase()) {
            case 'open':
                return 'status-open'
            case 'closed':
                return 'status-closed'
            case 'merit list pending':
            case 'preliminary result pending':
                return 'status-pending'
            case 'selection pending':
                return 'status-pending'
            default:
                return 'status-default'
        }
    }

    const getApplicationVillages = (application) => (
        Array.isArray(application.villageList) ? application.villageList : []
    )

    const talukaOptions = [...new Set(applications.map(app => app.taluka).filter(Boolean))]
        .sort(naturalSort)

    const villageOptions = [
        ...new Set(
            applications.flatMap(app => getApplicationVillages(app)).filter(Boolean)
        )
    ].sort(naturalSort)

    const statusOptions = [...new Set(applications.map(app => app.status).filter(Boolean))]
        .sort(naturalSort)

    const filteredApplications = applications.filter(app => {
        const villages = getApplicationVillages(app)

        const matchesTaluka = !selectedTaluka || app.taluka === selectedTaluka
        const matchesVillage = !selectedVillage || villages.includes(selectedVillage)
        const matchesStatus = !selectedStatus || app.status === selectedStatus

        return matchesTaluka && matchesVillage && matchesStatus
    })

    const handleViewApplicants = (applicationId, allowView) => {
        if (allowView) {
            navigate(`/zp-staff/${applicationId}/applicants`)
        }
    }

    const handleEditApplication = (applicationId, allowEdit) => {
        if (allowEdit) {
            navigate(`/zp-staff/${applicationId}/edit`)
        }
    }

    const handleViewDetails = (descriptionUrl) => {
        if (descriptionUrl) {
            window.open(toAbsoluteFileUrl(descriptionUrl), '_blank', 'noopener,noreferrer')
        }
    }

    if (loading) {
        return (
            <div className="page-container">
                <div className="page-content">
                    <PageLoader message="Loading applications..." />
                </div>
            </div>
        )
    }

    return (
        <div className="page-container">
            <div className="view-applications-container">
                <div className="page-header">
                    <h1>All Applications</h1>
                    <p>View and manage all application submissions</p>
                </div>

                <InlineMessage>{error}</InlineMessage>

                {applications.length > 0 && (
                    <div className="filters-section">
                        <div className="filter-group">
                            <label htmlFor="talukaFilter">Taluka</label>
                            <select
                                id="talukaFilter"
                                value={selectedTaluka}
                                onChange={(e) => setSelectedTaluka(e.target.value)}
                                className="filter-select"
                            >
                                <option value="">All Taluka</option>
                                {talukaOptions.map((taluka) => (
                                    <option key={taluka} value={taluka}>
                                        {taluka}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="filter-group">
                            <label htmlFor="villageFilter">Village Name</label>
                            <select
                                id="villageFilter"
                                value={selectedVillage}
                                onChange={(e) => setSelectedVillage(e.target.value)}
                                className="filter-select"
                            >
                                <option value="">All Villages</option>
                                {villageOptions.map((village) => (
                                    <option key={village} value={village}>
                                        {village}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="filter-group">
                            <label htmlFor="statusFilter">Status</label>
                            <select
                                id="statusFilter"
                                value={selectedStatus}
                                onChange={(e) => setSelectedStatus(e.target.value)}
                                className="filter-select"
                            >
                                <option value="">All Status</option>
                                {statusOptions.map((status) => (
                                    <option key={status} value={status}>
                                        {status}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                )}

                {filteredApplications.length === 0 ? (
                    <EmptyState
                        icon="📋"
                        title={applications.length === 0 ? 'No applications found' : 'No matching applications'}
                        description={
                            applications.length === 0
                                ? 'Create a new application to get started.'
                                : 'Adjust the selected filters to see more applications.'
                        }
                        actions={applications.length === 0 ? (
                            <button
                                className="primary-btn"
                                onClick={() => navigate('/zp-staff/create-application')}
                            >
                                Create New Application
                            </button>
                        ) : null}
                    />
                ) : (
                    <div className="applications-list">
                        {filteredApplications.map((app) => (
                            <div key={app.id} className="application-card">
                                <div className="card-banner">
                                    <img
                                        src={toAbsoluteFileUrl(app.bannerImgUrl) || FALLBACK_BANNER}
                                        alt="Application Banner"
                                        onError={(e) => {
                                            if (e.target.src !== FALLBACK_BANNER) {
                                                e.target.src = FALLBACK_BANNER
                                            }
                                        }}
                                    />
                                </div>

                                <div className="card-content">
                                    <div className="card-details">

                                        <div className="detail-row">
                                            <span className="detail-label">Application Name:</span>
                                            <span className="detail-value">{app.name}</span>
                                        </div>

                                        <div className="detail-row">
                                            <span className="detail-label">Taluka:</span>
                                            <span className="detail-value">{app.taluka}</span>
                                        </div>

                                        <div className="detail-row">
                                            <span className="detail-label">Village :</span>
                                            <span className="detail-value">{getApplicationVillages(app).join(', ') || '-'}</span>
                                        </div>

                                        <div className="detail-row">
                                            <span className="detail-label">Applicant Count :</span>
                                            <span className="detail-value">{app.applicantCount}</span>
                                        </div>

                                        <div className="detail-row">
                                            <span className="detail-label">Start Date:</span>
                                            <span className="detail-value">{formatDateDisplay(app.startDate)}</span>
                                        </div>

                                        <div className="detail-row">
                                            <span className="detail-label">End Date:</span>
                                            <span className="detail-value">{formatDateDisplay(app.endDate)}</span>
                                        </div>

                                        <div className="detail-row">
                                            <span className="detail-label">Status:</span>
                                            <span className={`status-badge ${getStatusColor(app.status)}`}>
                        {app.status}
                      </span>
                                        </div>
                                    </div>

                                    <div className="card-actions">
                                        <button
                                            className="apply-btn btn-view-applicants"
                                            onClick={() => handleViewApplicants(app.id, app.allowViewApplicants)}
                                            disabled={!app.allowViewApplicants}
                                        >
                                            View Applicants
                                        </button>

                                        <button
                                            className={`apply-btn btn-edit-application ${!app.allowEdit ? 'disabled' : ''}`}
                                            onClick={() => handleEditApplication(app.id, app.allowEdit)}
                                            disabled={!app.allowEdit}
                                        >
                                            Edit Application
                                        </button>

                                        <button
                                            className="apply-btn btn-view-details"
                                            onClick={() => handleViewDetails(app.descriptionUrl)}
                                            disabled={!app.descriptionUrl}
                                        >
                                            View Details
                                        </button>

                                        {app.allowCorrigendum && (
                                            <div className="corrigendum-action">
                                                <button
                                                    className="apply-btn btn-corrigendum"
                                                    onClick={() => navigate(`/zp-staff/${app.id}/corrigendum`)}
                                                >
                                                    Add/Edit Corrigendum
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}

export default ViewApplication
