import React from "react";

// שדה טקסט עם תווית, ומתחתיו שגיאה או הסבר
const PanelField = ({ label, hint, error, ...props }) => (
  <label className="field">
    {label}
    <input className="text-input" aria-invalid={Boolean(error)} aria-describedby={error ? `${props.name}-error` : undefined} {...props} />
    {error ? <span className="error" id={`${props.name}-error`}>{error}</span> : hint && <small>{hint}</small>}
  </label>
);

export default PanelField;
