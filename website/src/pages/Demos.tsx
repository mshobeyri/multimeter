import FadeIn from '../components/FadeIn'
import PageHero from '../components/PageHero'
import PlaylistShowcase from '../components/PlaylistShowcase'
import Seo from '../components/Seo'
import { playlists } from 'virtual:youtube-playlist'

const FEATURED_DEMO_ID = 'lqSktxegPvk'

const demoPlaylist = playlists.find(
  (playlist) => playlist.id === 'PL_GvdPBZ-KR6cTAyzewASaUDbZt_B9POH',
)

export default function Demos() {
  if (!demoPlaylist) {
    return null
  }

  const featureDemos = {
    ...demoPlaylist,
    videos: demoPlaylist.videos.filter((video) => video.id !== FEATURED_DEMO_ID),
  }

  return (
    <div className="bg-surface pb-16 sm:pb-24">
      <Seo
        title="Demos — Multimeter"
        description="Watch the Multimeter demo: API tests that live in Git. Then browse short feature videos."
        path="/demos"
      />
      <PageHero
        eyebrow="Demo"
        title="API tests that live in Git"
        lead={
          <>
            Silent overview of Multimeter. Write a YAML API, run a test, commit, then let AI
            generate <code className="text-primary">.mmt</code> files next to your code.
          </>
        }
      />

      <section className="taste-section border-t border-border !pt-10 !pb-0">
        <div className="taste-wrap max-w-5xl space-y-10">
          <FadeIn>
            <div className="overflow-hidden border border-border bg-surface-light/30">
              <div className="relative aspect-video">
                <iframe
                  className="h-full w-full"
                  src={`https://www.youtube-nocookie.com/embed/${FEATURED_DEMO_ID}?rel=0&modestbranding=1`}
                  title="API Tests That Live in Git | Multimeter Demo"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            </div>
          </FadeIn>
          <PlaylistShowcase playlist={featureDemos} />
        </div>
      </section>
    </div>
  )
}
