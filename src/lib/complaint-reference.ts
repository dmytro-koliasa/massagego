/** Short case number shown to the reporter and to the admin. */
export function complaintReference(id: string): string {
	return id.slice(-8).toUpperCase();
}
