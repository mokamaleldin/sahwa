"use client";
import PageHeading,{PageEmblem} from "../components/shared/PageIdentity";
import UniversityMap from "../components/shared/UniversityMap";
export default function Universities(){
 return <main className="app-shell sahwa-page-surface pt-24 sm:pt-28 pb-14 sm:pb-20"><PageEmblem/><div className="page-container max-w-7xl relative z-10"><PageHeading title="الجامعات" description="اكتشف مجتمع صحوة في جامعتك" className="!mb-6 sm:!mb-8"/><UniversityMap/></div></main>;
}
