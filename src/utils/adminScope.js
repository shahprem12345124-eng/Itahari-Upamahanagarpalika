function getComplaintScope(admin) {
  if (admin?.role !== "ward_admin") return {};
  return { ward: `वडा नं. ${admin.wardNumber}` };
}

module.exports = { getComplaintScope };
