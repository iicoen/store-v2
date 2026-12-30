import { useEffect, useState } from "react";

// טופס בחלון צד: טיוטה, שגיאות ליד השדות, שמירה, ואזהרה על שינויים שלא נשמרו.
// isDirtyRef אומר למסך אם לשאול לפני סגירת החלון
const usePanelForm = (toDraft, findErrors, isDirtyRef) => {
  const [initial] = useState(toDraft);
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const isDirty = Object.keys(initial).some((key) => draft[key] !== initial[key]);
  useEffect(() => {
    isDirtyRef.current = isDirty;
    if (!isDirty) return undefined;
    const warn = (event) => event.preventDefault(); // רענון או סגירה של הדף
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty, isDirtyRef]);

  const field = (name) => ({
    name,
    value: draft[name],
    error: errors[name],
    onChange: (event) => {
      setDraft({ ...draft, [name]: event.target.value });
      setErrors({ ...errors, [name]: undefined });
    },
  });

  // action מחזירה הודעת שגיאה, או כלום אם הצליחה והחלון נסגר
  const run = async (action) => {
    setIsSaving(true);
    setMessage("");
    const error = await action();
    if (!error) return;
    setMessage(error);
    setIsSaving(false);
  };

  const submit = (save) => (event) => {
    event.preventDefault();
    const found = findErrors(draft);
    setErrors(found);
    const [firstError] = Object.keys(found);
    if (firstError) event.target.elements[firstError].focus();
    else run(() => save(draft));
  };

  return { draft, field, message, isSaving, isDirty, run, submit };
};

export default usePanelForm;
