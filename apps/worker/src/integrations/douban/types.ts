export interface DoubanRankResponse {
  subject_collection_items?: Array<{
    id?: string;
    title?: string;
    year?: string;
    card_subtitle?: string;
    pic?: {
      normal?: string;
      large?: string;
    };
    cover?: {
      url?: string;
    };
    rating?: {
      value?: number;
      count?: number;
    };
    type?: string;
  }>;
  subject_collection?: {
    name?: string;
  };
}

export interface DoubanSearchResponse {
  items?: Array<{
    layout?: string;
    target_id?: string;
    target_type?: string;
    target?: {
      id?: string;
      title?: string;
      year?: string;
      rating?: {
        value?: number;
      };
      card_subtitle?: string;
      cover_url?: string;
    };
  }>;
  subjects?: {
    items?: Array<{
      target_id?: string;
      target_type?: string;
      target?: {
        id?: string;
        title?: string;
        year?: string;
        rating?: {
          value?: number;
        };
        card_subtitle?: string;
        cover_url?: string;
      };
    }>;
  };
}

export interface DoubanCreditsResponse {
  items?: Array<{
    id?: string;
    name?: string;
    character?: string;
    avatar?: {
      large?: string;
      normal?: string;
    };
    url?: string;
    sharing_url?: string;
  }>;
  actors?: Array<{
    id?: string;
    name?: string;
    character?: string;
    avatar?: {
      large?: string;
      normal?: string;
    };
    url?: string;
  }>;
}

export interface DoubanAnnualPageResponse {
  id: number;
  alias: string;
  title: string;
  widgets?: DoubanAnnualWidget[];
}

export interface DoubanAnnualWidget {
  id: number;
  idx: number;
  kind: number;
  title: string;
  payload?: {
    source?: string;
    title?: string;
    title_img?: string;
  };
  source_data?: {
    subject_collection?: {
      id?: number;
      title?: string;
      subject_type?: string;
    };
    subject_collection_items?: Array<{
      id?: string;
      title?: string;
      card_subtitle?: string;
      cover_url?: string;
      url?: string;
      rating?: {
        value?: number;
        rating_count?: number;
      };
      kind?: number;
    }>;
  };
}

export interface DoubanSubjectCollectionResponse {
  title?: string;
  description?: string;
  total?: number;
  updated_at?: string;
  background_color?: string;
  cover_url?: string;
  header_bg_image?: string;
  header_fg_image?: string;
  subject_collection_items?: Array<{
    id?: string;
    title?: string;
    description?: string;
    rank?: number;
    rank_value?: number;
    card_subtitle?: string;
    cover_url?: string;
    url?: string;
    actions?: string[];
    rating?: {
      value?: number;
      count?: number;
    };
    pic?: {
      large?: string;
      normal?: string;
    };
  }>;
}

export interface DoubanSubjectDetailResponse {
  id?: string;
  title?: string;
  original_title?: string;
  year?: string;
  intro?: string;
  url?: string;
  cover_url?: string;
  comment_count?: number;
  countries?: string[];
  genres?: string[];
  durations?: string[];
  pubdate?: string[];
  aka?: string[];
  rating?: {
    count?: number;
    value?: number;
  };
  pic?: {
    large?: string;
    normal?: string;
  };
  actors?: Array<{
    name?: string;
  }>;
  directors?: Array<{
    name?: string;
  }>;
  honor_infos?: Array<{
    rank?: number;
    title?: string;
  }>;
}

export interface DoubanInterestsResponse {
  total?: number;
  interests?: Array<{
    id?: string;
    comment?: string;
    create_time?: string;
    vote_count?: number;
    rating?: {
      value?: number;
    };
    user?: {
      name?: string;
      avatar?: string;
      url?: string;
    };
  }>;
}

export interface DoubanSubjectPhotosResponse {
  photos?: Array<{
    id?: string;
    title?: string;
    description?: string;
    url?: string;
    sharing_url?: string;
    image?: {
      large?: {
        url?: string;
      };
      normal?: {
        url?: string;
      };
      small?: {
        url?: string;
      };
    };
  }>;
}

export interface DoubanSubjectTrailersResponse {
  trailers?: Array<{
    id?: string;
    title?: string;
    type_name?: string;
    runtime?: string;
    cover_url?: string;
    video_url?: string;
    sharing_url?: string;
    url?: string;
  }>;
}

export interface DoubanSubjectVideosResponse {
  videos?: Array<{
    id?: string;
    title?: string;
    type_name?: string;
    runtime?: string;
    cover_url?: string;
    video_url?: string;
    sharing_url?: string;
    url?: string;
  }>;
}
