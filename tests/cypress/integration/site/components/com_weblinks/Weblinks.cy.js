describe('Test in frontend that the weblinks', () => {
  beforeEach(() => cy.task('queryDB', "DELETE FROM #__weblinks WHERE title like '%test weblink%'"));

  it('can display a list of weblinks in a category', () => {
    cy.db_createWeblink({ title: 'automated test weblink 1' })
      .then((weblink) => cy.db_createWeblink({ title: 'automated test weblink 2', catid: weblink.catid }))
      .then((weblink) => cy.db_createWeblink({ title: 'automated test weblink 3', catid: weblink.catid }))
      .then((weblink) => cy.db_createWeblink({ title: 'automated test weblink 4', catid: weblink.catid }))
      .then((weblink) => {
        cy.visit(`/index.php?option=com_weblinks&view=category&id=${weblink.catid}`);

        cy.contains('automated test weblink 1');
        cy.contains('automated test weblink 2');
        cy.contains('automated test weblink 3');
        cy.contains('automated test weblink 4');
      });
  });

  it('can display a single weblink', () => {
    cy.db_createWeblink({ title: 'Single test weblink', url: 'http://example.com' })
      .then((weblink) => {
        cy.visit(`/index.php?option=com_weblinks&view=weblink&id=${weblink.id}`);

        cy.contains('Single test weblink');
        cy.get('a[href="http://example.com"]').should('exist');
      });
  });

  it('can create a weblink through the form', () => {
    cy.doFrontendLogin();
    cy.visit('/index.php?option=com_weblinks&view=form&layout=edit');

    cy.get('#jform_title').type('Form test weblink');
    cy.get('#jform_url').type('http://example.com');
    cy.get('button.btn.btn-primary[onclick="Joomla.submitbutton(\'weblink.save\')"]').click();

    cy.checkForSystemMessage('Web Link successfully submitted.');
  });

  it('Visit a weblink and check the hits is incremented by one', () => {
    cy.db_updateExtensionParameter('count_clicks', '1', 'com_weblinks');
    cy.db_createWeblink({ title: 'automated test weblink', url: Cypress.config('baseUrl') })
      .then((weblink) => {
        cy.visit(`/index.php?option=com_weblinks&view=category&id=${weblink.catid}`);

        cy.get('div.list-hits.badge.bg-info.float-end').invoke('text').then((text) => {
          const hitsBefore = parseInt(text.match(/\d+/)[0], 10);

          cy.contains('a', 'automated test weblink').invoke('removeAttr', 'target').click();
          cy.go('back');

          cy.get('div.list-hits.badge.bg-info.float-end').invoke('text').then((text) => {
            const hitsAfter = parseInt(text.match(/\d+/)[0], 10);
            expect(hitsAfter).to.equal(hitsBefore + 1);
          });
        });
      });
  });

  it('Visit a weblink and check the hits is not incremented', () => {
    cy.db_updateExtensionParameter('count_clicks', '0', 'com_weblinks');
    cy.db_createWeblink({ title: 'automated test weblink', url: Cypress.config('baseUrl') })
      .then((weblink) => {
        cy.visit(`/index.php?option=com_weblinks&view=category&id=${weblink.catid}`);

        cy.get('div.list-hits.badge.bg-info.float-end').invoke('text').then((text) => {
          const hitsBefore = parseInt(text.match(/\d+/)[0], 10);

          cy.contains('a', 'automated test weblink').invoke('removeAttr', 'target').click();
          cy.go('back');

          cy.get('div.list-hits.badge.bg-info.float-end').invoke('text').then((text) => {
            const hitsAfter = parseInt(text.match(/\d+/)[0], 10);
            expect(hitsAfter).to.equal(hitsBefore);
          });
        });
      });
  });

  it('should show correct rel attribute for follow', () => {
    cy.db_updateExtensionParameter('follow', 'follow', 'com_weblinks');
    cy.db_createWeblink({ title: 'Follow Test', url: 'https://follow.example' })
      .then((weblink) => {
        cy.visit(`/index.php?option=com_weblinks&view=category&id=${weblink.catid}`);
        cy.contains('a', 'Follow Test').should('have.attr', 'rel', 'follow');
      });
  });

  it('should show correct rel attribute for nofollow', () => {
    cy.db_updateExtensionParameter('follow', 'nofollow', 'com_weblinks');
    cy.db_createWeblink({ title: 'Nofollow Test', url: 'https://nofollow.example' })
      .then((weblink) => {
        cy.visit(`/index.php?option=com_weblinks&view=category&id=${weblink.catid}`);
        cy.contains('a', 'Nofollow Test').should('have.attr', 'rel', 'nofollow');
      });
  });

    it('does not display unpublished, trashed, expired, or restricted weblinks in category list', () => {
    cy.db_createWeblink({ title: 'Visible test weblink' })
      .then((weblink) => {
        cy.db_createWeblink({ title: 'Unpublished test weblink', catid: weblink.catid, state: 0 });
        cy.db_createWeblink({ title: 'Trashed test weblink', catid: weblink.catid, state: -2 });
        cy.db_createWeblink({ title: 'Expired test weblink', catid: weblink.catid, publish_down: '2020-01-01 00:00:00' });
        cy.db_createWeblink({ title: 'Restricted link test weblink', catid: weblink.catid, access: 3 })
          .then(() => {
            cy.visit(`/index.php?option=com_weblinks&view=category&id=${weblink.catid}`);
            cy.contains('Visible test weblink').should('exist');
            cy.contains('Unpublished test weblink').should('not.exist');
            cy.contains('Trashed test weblink').should('not.exist');
            cy.contains('Expired test weblink').should('not.exist');
            cy.contains('Restricted link test weblink').should('not.exist');
          });
      });
  });

  it('does not show weblinks in an unpublished category', () => {
    cy.db_createWeblink({ title: 'Unpublished cat test weblink' }).then((weblink) => {
      cy.task('queryDB', `SELECT published FROM #__categories WHERE id = ${weblink.catid}`).then((rows) => {
        const originalPublished = rows[0].published;
        cy.task('queryDB', `UPDATE #__categories SET published = 0 WHERE id = ${weblink.catid}`);
        cy.request({
          url: `/index.php?option=com_weblinks&view=category&id=${weblink.catid}`,
          failOnStatusCode: false,
        }).then((response) => {
          expect([404]).to.include(response.status);
        });
        cy.visit(`/index.php?option=com_weblinks&view=category&id=${weblink.catid}`, { failOnStatusCode: false });
        cy.contains('Unpublished cat test weblink').should('not.exist');
        cy.task('queryDB', `UPDATE #__categories SET published = ${originalPublished} WHERE id = ${weblink.catid}`);
      });
    });
  });

  it('does not show weblinks in a restricted category', () => {
    cy.db_createWeblink({ title: 'Restricted cat test weblink' }).then((weblink) => {
      cy.task('queryDB', `SELECT access FROM #__categories WHERE id = ${weblink.catid}`).then((rows) => {
        const originalAccess = rows[0].access;
        cy.task('queryDB', `UPDATE #__categories SET access = 3 WHERE id = ${weblink.catid}`);
        cy.request({
          url: `/index.php?option=com_weblinks&view=category&id=${weblink.catid}`,
          failOnStatusCode: false,
        }).then((response) => {
          expect([403, 404]).to.include(response.status);
        });
        cy.visit(`/index.php?option=com_weblinks&view=category&id=${weblink.catid}`, { failOnStatusCode: false });
        cy.contains('Restricted cat test weblink').should('not.exist');
        cy.task('queryDB', `UPDATE #__categories SET access = ${originalAccess} WHERE id = ${weblink.catid}`);
      });
    });
  });
});
