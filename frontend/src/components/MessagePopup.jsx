import React from "react";

const MessagePopup = ({ message }) => (message ? <div className="toast" role="status">{message}</div> : null);

export default MessagePopup;
