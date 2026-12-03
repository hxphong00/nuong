/** Existing stored audit timestamps use whole seconds and an explicit UTC offset. */
export const utcTimestampSeconds = (date = new Date()) => date.toISOString().slice(0, 19) + "+00:00";
