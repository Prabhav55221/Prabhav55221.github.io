---
layout: default
permalink: /blog/
title: Blog
---

# Blog

Since reading papers has become less of a habit for people and more of a habit for Claude, I will try to post blogs of my papers here. Hopefully, they are **shorter** and more **easily readable**. 

*Disclaimer:* While they are written by me, Claude does help me draw up some of the nice animations.

---

<div class="notes-list">
  {% assign posts = site.blog | sort: 'date' | reverse %}
  {% for post in posts %}
  <div class="notes-item">
    <div class="notes-meta">
      <span class="notes-date">{{ post.date | date: "%Y-%m-%d" }}</span>
      {% if post.venue %}<span class="notes-topic">[{{ post.venue }}]</span>{% endif %}
    </div>
    <h3><a href="{{ post.url }}">{{ post.title }}</a></h3>
    {% if post.authors %}<div class="paper-ref">{% for a in post.authors %}{{ a.name }}{% unless forloop.last %}, {% endunless %}{% endfor %}</div>{% endif %}
    <div class="notes-excerpt">{{ post.excerpt | strip_html | truncate: 220 }}</div>
  </div>
  {% endfor %}
</div>
