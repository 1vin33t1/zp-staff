export default function FileUploadField({
    id,
    label,
    value,
    accept,
    isUploading,
    isDisabled,
    onUpload,
    uploadedLabel = 'Uploaded',
}) {
    return (
        <div className="form-field">
            <label className="form-label">
                {label} <span className="required">*</span>
            </label>
            <div className="upload-section">
                <input
                    type="file"
                    id={id}
                    onChange={(event) => {
                        const file = event.target.files?.[0]
                        // Clear so re-selecting the same file fires onChange again.
                        event.target.value = ''
                        if (file) onUpload(file)
                    }}
                    accept={accept}
                    disabled={isUploading || isDisabled}
                />
                <label htmlFor={id} className={`upload-btn ${value ? 'uploaded' : ''}`}>
                    {isUploading ? 'Uploading...' : value ? uploadedLabel : `Upload ${label}`}
                </label>
                {value && <div className="upload-filename">{value}</div>}
            </div>
        </div>
    )
}
