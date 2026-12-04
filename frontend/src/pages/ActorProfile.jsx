import { useEffect, useState } from 'react';
import { useParams, useLocation, useSearchParams } from 'react-router-dom';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import ActorBanner from '../components/actor/ActorBanner';
import ActorBio from '../components/actor/ActorBio';
import Filmography from '../components/actor/Filmography';
import AwardsSection from '../components/actor/AwardsSection';
import useUserStore from '../store/useUserStore';

const uniqueCredits = (credits = []) => {
  const byIdentity = new Map();
  for (const credit of credits) {
    const normalizedTitle = String(credit.title || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const key = credit.id != null ? `${credit.type || 'movie'}:${credit.id}` : `${credit.type || 'movie'}:${normalizedTitle}:${credit.year || ''}`;
    const previous = byIdentity.get(key);
    byIdentity.set(key, previous ? {
      ...previous,
      ...Object.fromEntries(Object.entries(credit).filter(([, value]) => value !== '' && value != null)),
      role: credit.role || previous.role || '',
      image: credit.image || previous.image || '',
      year: credit.year || previous.year || ''
    } : credit);
  }
  return [...byIdentity.values()];
};

const ActorProfile = () => {
  const { id } = useParams();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const passedActor = location.state?.actor;
  const actorName = passedActor?.name || searchParams.get('name') || '';
  const searchCatalogPeople = useUserStore((state) => state.searchCatalogPeople);
  const fetchCatalogPerson = useUserStore((state) => state.fetchCatalogPerson);
  const [catalogImage, setCatalogImage] = useState("");
  const [catalogPerson, setCatalogPerson] = useState(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    fetchCatalogPerson(id).then((person) => {
      if (!cancelled) {
        setCatalogPerson(person);
        if (person.image) setCatalogImage(person.image);
      }
    }).catch(() => {});
    searchCatalogPeople(actorName)
      .then((people) => {
        const normalizeName = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        const expectedName = normalizeName(actorName);
        const exactMatch = people.find((person) => normalizeName(person.name) === expectedName)
          || people.find((person) => normalizeName(person.name).includes(expectedName) || expectedName.includes(normalizeName(person.name)));
        if (!cancelled && exactMatch?.image) setCatalogImage(exactMatch.image);
      })
      .catch(() => {
        if (!cancelled) setCatalogImage((current) => current || passedActor?.image || "");
      });
    return () => { cancelled = true; };
  }, [id, actorName, searchCatalogPeople, fetchCatalogPerson, passedActor?.image]);

  // Ignore details from the previous route while the next person request is loading.
  const currentCatalogPerson = String(catalogPerson?.id) === String(id) ? catalogPerson : null;
  const catalogCredits = uniqueCredits(currentCatalogPerson?.characters || []);

  const actor = {
    name: currentCatalogPerson?.name || actorName || "Person not found",
    image: currentCatalogPerson?.image || passedActor?.image || "",
    stats: {
      movies: catalogCredits.length,
      awards: currentCatalogPerson?.awards?.length || 0
    },
    bio: currentCatalogPerson?.biography ? [currentCatalogPerson.biography] : [],
    facts: [
      ...(currentCatalogPerson?.birth ? [{ label: "Born", value: currentCatalogPerson.birth }] : []),
      ...(currentCatalogPerson?.death ? [{ label: "Died", value: currentCatalogPerson.death }] : []),
      ...(currentCatalogPerson?.birthPlace ? [{ label: "Birthplace", value: currentCatalogPerson.birthPlace }] : []),
      ...(passedActor?.role ? [{ label: "Role", value: passedActor.role }] : [])
    ],
    filmography: catalogCredits,
    awards: currentCatalogPerson?.awards || []
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground overflow-x-hidden font-sans">
      <Navbar />
      
      <main className="flex-1 w-full max-w-[1200px] mx-auto pb-16 px-4 md:px-8 pt-8">
        <ActorBanner
          name={actor.name}
          image={catalogImage}
          stats={actor.stats}
        />
        
        <ActorBio 
          bio={actor.bio} 
          facts={actor.facts} 
        />
        
        <Filmography movies={actor.filmography} />
        
        <AwardsSection awards={actor.awards} />
      </main>

      <Footer />
    </div>
  );
};

export default ActorProfile;
