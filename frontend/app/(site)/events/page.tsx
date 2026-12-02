import type { Metadata } from "next";
import EventsBrowser from "@/components/EventsBrowser";

export const metadata: Metadata = {
  title: "Gatherings & Events",
  description:
    "Weekly Sabbaths, Torah study and prayer, in person and over Zoom, with the Hebrew calendar for the year, the month and the week.",
};

export default function EventsPage() {
  return <EventsBrowser />;
}
