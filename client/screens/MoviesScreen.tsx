import React, { useCallback } from "react";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { VodBrowser } from "@/components/VodBrowser";
import { useVod } from "@/hooks/useVod";
import { Movie } from "@/lib/xtream-vod";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type MovieItem = Movie & { image?: string };

export default function MoviesScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const vod = useVod();

  const loadCategories = useCallback(() => vod!.movieCategories(), [vod]);
  const loadItems = useCallback(
    async (categoryId: string): Promise<MovieItem[]> =>
      (await vod!.movies(categoryId)).map((m) => ({ ...m, image: m.poster })),
    [vod],
  );
  const searchAll = useCallback(
    async (q: string): Promise<MovieItem[]> =>
      (await vod!.searchMovies(q)).map((m) => ({
        ...m,
        image: m.poster,
      })),
    [vod],
  );
  const onSelect = useCallback(
    (m: MovieItem) => {
      if (!vod) return;
      navigation.navigate("VodPlayer", {
        items: [
          {
            url: vod.movieUrl(m),
            headers: m.headers,
            title: m.name,
            poster: m.poster,
          },
        ],
        index: 0,
      });
    },
    [navigation, vod],
  );

  if (!vod) return null;
  return (
    <VodBrowser<MovieItem>
      title="Movies"
      icon="film"
      memoryKey="movies"
      noun="movies"
      loadCategories={loadCategories}
      loadItems={loadItems}
      onSelect={onSelect}
      searchAll={searchAll}
    />
  );
}
