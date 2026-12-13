/**
 * Local timezone-safe date formatting utilities.
 * Avoids UTC off-by-one bugs from `new Date().toISOString().split('T')[0]`.
 */

/**
 * Returns 'YYYY-MM-DD' in local time (or shifted by explicit timezoneOffset in minutes).
 * @param {Date|string|number} dateInput
 * @param {number|null} timezoneOffset - Same sign convention as Date.prototype.getTimezoneOffset() (UTC - local)
 * @returns {string}
 */
export function getLocalDateString(dateInput = new Date(), timezoneOffset = null) {
    const d = dateInput instanceof Date ? new Date(dateInput.getTime()) : new Date(dateInput);
    if (Number.isNaN(d.getTime())) {
        return getLocalDateString(new Date(), timezoneOffset);
    }

    if (typeof timezoneOffset === 'number' && !Number.isNaN(timezoneOffset)) {
        const shifted = new Date(d.getTime() - timezoneOffset * 60000);
        return shifted.toISOString().split('T')[0];
    }

    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/**
 * Returns 'YYYY-MM-DDTHH:mm' in local time for <input type="datetime-local">.
 * @param {Date|string|number} dateInput
 * @returns {string}
 */
export function getLocalDateTimeInputValue(dateInput = new Date()) {
    const d = dateInput instanceof Date ? new Date(dateInput.getTime()) : new Date(dateInput);
    if (Number.isNaN(d.getTime())) {
        return getLocalDateTimeInputValue(new Date());
    }

    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
}
