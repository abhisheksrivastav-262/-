export const permanentDeleteTargets = Object.freeze({
  home_sections: { table: 'site_page_sections', pageSlug: 'home', titleColumn: 'title' },
  about_sections: { table: 'site_page_sections', pageSlug: 'about', titleColumn: 'title' },
  page_mission_vision_sections: { table: 'site_page_sections', pageSlug: 'mission-vision', titleColumn: 'title' },
  page_objectives_sections: { table: 'site_page_sections', pageSlug: 'objectives', titleColumn: 'title' },
  page_structure_sections: { table: 'site_page_sections', pageSlug: 'structure', titleColumn: 'title' },
  page_welfare_sections: { table: 'site_page_sections', pageSlug: 'welfare', titleColumn: 'title' },
  page_timely_justice_sections: { table: 'site_page_sections', pageSlug: 'timely-justice', titleColumn: 'title' },
  page_membership_sections: { table: 'site_page_sections', pageSlug: 'membership', titleColumn: 'title' },
  page_join_sections: { table: 'site_page_sections', pageSlug: 'join', titleColumn: 'title' },
  page_activities_sections: { table: 'site_page_sections', pageSlug: 'activities', titleColumn: 'title' },
  page_donate_sections: { table: 'site_page_sections', pageSlug: 'donate', titleColumn: 'title' },
  page_contact_sections: { table: 'site_page_sections', pageSlug: 'contact', titleColumn: 'title' },
  projects: { table: 'projects', titleColumn: 'title' },
  news: { table: 'news', titleColumn: 'title' },
  events: { table: 'events', titleColumn: 'title' },
  photo_albums: { table: 'photo_albums', titleColumn: 'title' },
  gallery_images: { table: 'gallery_images', titleColumn: 'caption' },
  videos: { table: 'videos', titleColumn: 'title' },
  awards: { table: 'awards', titleColumn: 'title' },
  annual_audit_reports: { table: 'annual_audit_reports', titleColumn: 'title' },
  homepage_slides: { table: 'homepage_slides', titleColumn: 'title' },
  management_team: { table: 'management_team', titleColumn: 'name' },
});

export function describeContentDeleteTarget(type) {
  return Object.hasOwn(permanentDeleteTargets, type) ? permanentDeleteTargets[type] : null;
}
